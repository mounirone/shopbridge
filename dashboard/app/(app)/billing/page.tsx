'use client';

import { useEffect, useState } from 'react';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { api } from '@/lib/api';

interface Plan {
  plan: 'STARTER' | 'GROWTH' | 'PRO' | 'ENTERPRISE';
  priceUsd: number | null;
  ordersIncludedPerMo: number;
  headline: string;
}

interface MerchantProfile {
  subscription: { plan: string; status: string; trialEndsAt: string | null } | null;
}

export default function BillingPage() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [merchant, setMerchant] = useState<MerchantProfile | null>(null);
  const [pendingPlan, setPendingPlan] = useState<string | null>(null);

  useEffect(() => {
    api.get<Plan[]>('/billing/plans').then(setPlans);
    api.get<MerchantProfile>('/merchant/me').then(setMerchant);
  }, []);

  async function handleChoosePlan(plan: Plan['plan']) {
    if (plan === 'ENTERPRISE') {
      window.location.href = 'mailto:sales@shopbridge.io?subject=ShopBridge Enterprise';
      return;
    }
    setPendingPlan(plan);
    try {
      const result = await api.post<{ checkoutUrl: string | null; changed: boolean }>('/billing/checkout-session', {
        plan,
        successUrl: `${window.location.origin}/billing?upgraded=1`,
        cancelUrl: `${window.location.origin}/billing`,
      });
      if (result.checkoutUrl) {
        window.location.href = result.checkoutUrl;
      } else {
        window.location.reload(); // plan changed in place, no checkout needed
      }
    } finally {
      setPendingPlan(null);
    }
  }

  async function handleManageBilling() {
    const result = await api.post<{ portalUrl: string }>('/billing/portal-session', {
      returnUrl: window.location.href,
    });
    window.location.href = result.portalUrl;
  }

  const currentPlan = merchant?.subscription?.plan;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-xl font-medium text-ink">Billing</h2>
          {merchant?.subscription && (
            <p className="mt-1 text-sm text-ink-soft">
              Current plan: <span className="font-medium text-ink">{merchant.subscription.plan}</span>{' '}
              <Badge tone={merchant.subscription.status === 'PAST_DUE' ? 'red' : 'green'}>{merchant.subscription.status}</Badge>
            </p>
          )}
        </div>
        <Button variant="secondary" onClick={handleManageBilling}>
          Manage billing
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {plans.map((plan) => (
          <Card key={plan.plan} className={plan.plan === currentPlan ? 'border-accent' : undefined}>
            <CardBody className="flex flex-col gap-3">
              <div>
                <h3 className="font-display text-base font-medium text-ink">{plan.plan}</h3>
                <p className="mt-1 text-sm text-ink-soft">{plan.headline}</p>
              </div>
              <div className="font-display text-2xl font-medium text-ink">
                {plan.priceUsd ? `$${plan.priceUsd}` : 'Custom'}
                {plan.priceUsd && <span className="text-sm font-normal text-ink-soft">/mo</span>}
              </div>
              <p className="text-xs text-ink-soft">
                {plan.ordersIncludedPerMo > 0 ? `${plan.ordersIncludedPerMo.toLocaleString()} orders/mo included` : 'Unlimited orders'}
              </p>
              <Button
                variant={plan.plan === currentPlan ? 'secondary' : 'primary'}
                disabled={plan.plan === currentPlan || pendingPlan === plan.plan}
                onClick={() => handleChoosePlan(plan.plan)}
              >
                {plan.plan === currentPlan ? 'Current plan' : plan.plan === 'ENTERPRISE' ? 'Contact sales' : 'Choose plan'}
              </Button>
            </CardBody>
          </Card>
        ))}
      </div>
    </div>
  );
}
