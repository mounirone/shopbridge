import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import Stripe from 'stripe';
import { PrismaService } from '../prisma/prisma.service';

/**
 * Maps the brief's plan tiers to env-configured Stripe Price IDs and
 * their order-volume entitlement. Kept in code (not the DB) since plan
 * definitions change rarely and shouldn't require a migration to edit.
 */
const PLAN_CONFIG = {
  STARTER: { priceEnvVar: 'STRIPE_PRICE_STARTER', ordersIncludedPerMo: 50 },
  GROWTH: { priceEnvVar: 'STRIPE_PRICE_GROWTH', ordersIncludedPerMo: 500 },
  PRO: { priceEnvVar: 'STRIPE_PRICE_PRO', ordersIncludedPerMo: 5000 },
  ENTERPRISE: { priceEnvVar: null, ordersIncludedPerMo: 0 }, // 0 = unlimited, sold off-platform via sales contact
} as const;

type PlanKey = keyof typeof PLAN_CONFIG;

@Injectable()
export class BillingService {
  private readonly logger = new Logger('BillingService');
  private stripe: Stripe;

  constructor(private prisma: PrismaService) {
    this.stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: '2024-06-20' });
  }

  async getPlans() {
    return [
      { plan: 'STARTER', priceUsd: 19, ordersIncludedPerMo: 50, headline: 'For stores just getting started with Shopify Checkout.' },
      { plan: 'GROWTH', priceUsd: 49, ordersIncludedPerMo: 500, headline: 'For growing stores syncing a full catalog.' },
      { plan: 'PRO', priceUsd: 99, ordersIncludedPerMo: 5000, headline: 'For high-volume stores that need priority sync.' },
      { plan: 'ENTERPRISE', priceUsd: null, ordersIncludedPerMo: 0, headline: 'Custom volume, SLAs, and dedicated support.' },
    ];
  }

  private async getOrCreateStripeCustomer(merchantId: string): Promise<string> {
    const merchant = await this.prisma.merchant.findUnique({ where: { id: merchantId } });
    if (!merchant) throw new NotFoundException('Merchant not found');
    if (merchant.stripeCustomerId) return merchant.stripeCustomerId;

    const customer = await this.stripe.customers.create({
      email: merchant.billingEmail,
      name: merchant.name,
      metadata: { merchantId },
    });
    await this.prisma.merchant.update({ where: { id: merchantId }, data: { stripeCustomerId: customer.id } });
    return customer.id;
  }

  /**
   * Returns a Stripe-hosted Checkout URL for the merchant to subscribe
   * or change plans. We don't update the local Subscription row here —
   * that only happens once Stripe confirms via webhook, so the
   * database never reflects an unpaid intent.
   */
  async createCheckoutSession(merchantId: string, plan: PlanKey, successUrl: string, cancelUrl: string) {
    if (plan === 'ENTERPRISE') {
      throw new BadRequestException('Enterprise plans are set up by the ShopBridge team — contact sales@shopbridge.io');
    }
    const config = PLAN_CONFIG[plan];
    const priceId = process.env[config.priceEnvVar!];
    if (!priceId) throw new BadRequestException(`Stripe price is not configured for plan ${plan}`);

    const customerId = await this.getOrCreateStripeCustomer(merchantId);
    const existingSub = await this.prisma.subscription.findUnique({ where: { merchantId } });

    if (existingSub?.stripeSubscriptionId) {
      // Already subscribed — this is a plan change, not a new checkout.
      // Stripe's subscription update API handles proration automatically.
      await this.stripe.subscriptions.update(existingSub.stripeSubscriptionId, {
        items: [{ id: (await this.stripe.subscriptions.retrieve(existingSub.stripeSubscriptionId)).items.data[0].id, price: priceId }],
        proration_behavior: 'create_prorations',
      });
      return { checkoutUrl: null, changed: true };
    }

    const session = await this.stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: successUrl,
      cancel_url: cancelUrl,
      metadata: { merchantId, plan },
    });

    return { checkoutUrl: session.url, changed: false };
  }

  async createBillingPortalSession(merchantId: string, returnUrl: string) {
    const customerId = await this.getOrCreateStripeCustomer(merchantId);
    const session = await this.stripe.billingPortal.sessions.create({ customer: customerId, return_url: returnUrl });
    return { portalUrl: session.url };
  }

  /**
   * Verifies and routes Stripe webhook events. This is the only place
   * Subscription.status/plan/stripeSubscriptionId are written, keeping
   * "what the merchant is actually paying for" sourced from Stripe
   * rather than client-trusted requests.
   */
  async handleWebhook(rawBody: Buffer, signature: string) {
    let event: Stripe.Event;
    try {
      event = this.stripe.webhooks.constructEvent(rawBody, signature, process.env.STRIPE_WEBHOOK_SECRET!);
    } catch (err: any) {
      this.logger.warn(`Stripe webhook signature verification failed: ${err.message}`);
      throw new BadRequestException('Invalid Stripe webhook signature');
    }

    switch (event.type) {
      case 'checkout.session.completed':
        await this.onCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case 'customer.subscription.updated':
      case 'customer.subscription.created':
        await this.onSubscriptionUpdated(event.data.object as Stripe.Subscription);
        break;
      case 'customer.subscription.deleted':
        await this.onSubscriptionDeleted(event.data.object as Stripe.Subscription);
        break;
      case 'invoice.payment_failed':
        await this.onPaymentFailed(event.data.object as Stripe.Invoice);
        break;
      default:
        break; // not every Stripe event type needs a handler
    }

    return { received: true };
  }

  private async onCheckoutCompleted(session: Stripe.Checkout.Session) {
    const merchantId = session.metadata?.merchantId;
    const plan = session.metadata?.plan as PlanKey | undefined;
    if (!merchantId || !plan || !session.subscription) return;

    await this.prisma.subscription.upsert({
      where: { merchantId },
      create: {
        merchantId,
        plan: plan as any,
        status: 'ACTIVE',
        stripeSubscriptionId: session.subscription as string,
        ordersIncludedPerMo: PLAN_CONFIG[plan].ordersIncludedPerMo,
      },
      update: {
        plan: plan as any,
        status: 'ACTIVE',
        stripeSubscriptionId: session.subscription as string,
        ordersIncludedPerMo: PLAN_CONFIG[plan].ordersIncludedPerMo,
      },
    });
  }

  private async onSubscriptionUpdated(sub: Stripe.Subscription) {
    const existing = await this.prisma.subscription.findUnique({ where: { stripeSubscriptionId: sub.id } });
    if (!existing) return; // not one of ours, or not yet linked by checkout.session.completed

    await this.prisma.subscription.update({
      where: { id: existing.id },
      data: {
        status: this.mapStripeStatus(sub.status),
        currentPeriodStart: new Date(sub.current_period_start * 1000),
        currentPeriodEnd: new Date(sub.current_period_end * 1000),
        cancelAtPeriodEnd: sub.cancel_at_period_end,
      },
    });
  }

  private async onSubscriptionDeleted(sub: Stripe.Subscription) {
    await this.prisma.subscription.updateMany({
      where: { stripeSubscriptionId: sub.id },
      data: { status: 'CANCELED' },
    });
  }

  private async onPaymentFailed(invoice: Stripe.Invoice) {
    if (!invoice.subscription) return;
    await this.prisma.subscription.updateMany({
      where: { stripeSubscriptionId: invoice.subscription as string },
      data: { status: 'PAST_DUE' },
    });
  }

  private mapStripeStatus(status: Stripe.Subscription.Status) {
    const map: Record<string, string> = {
      trialing: 'TRIALING',
      active: 'ACTIVE',
      past_due: 'PAST_DUE',
      canceled: 'CANCELED',
      unpaid: 'PAST_DUE',
      paused: 'PAUSED',
    };
    return (map[status] ?? 'ACTIVE') as any;
  }
}
