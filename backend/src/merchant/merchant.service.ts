import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { generateApiKey } from '../common/utils/api-key.util';
import { InviteMemberDto } from './dto/invite-member.dto';
import { CreateStoreDto } from './dto/create-store.dto';

const MANAGE_ROLES: UserRole[] = ['OWNER', 'ADMIN'];

@Injectable()
export class MerchantService {
  constructor(private prisma: PrismaService) {}

  async getProfile(merchantId: string) {
    return this.prisma.merchant.findUnique({
      where: { id: merchantId },
      include: { subscription: true, stores: { include: { wooStore: true, shopifyStore: true } } },
    });
  }

  async updateProfile(merchantId: string, data: { name?: string; billingEmail?: string }) {
    return this.prisma.merchant.update({ where: { id: merchantId }, data });
  }

  // ── Team members ─────────────────────────────────────────────────

  async listMembers(merchantId: string) {
    return this.prisma.merchantMember.findMany({
      where: { merchantId },
      include: { user: { select: { id: true, email: true, firstName: true, lastName: true, isActive: true } } },
      orderBy: { invitedAt: 'asc' },
    });
  }

  /**
   * Invites a teammate by email. If the user already has a ShopBridge
   * account, they're attached immediately; otherwise a placeholder User
   * is created with no password — they complete signup (set password,
   * or sign in with Google using the same email) via the invite link
   * sent by AuthModule's email service (not modeled in this blueprint).
   */
  async inviteMember(merchantId: string, actingRole: UserRole, dto: InviteMemberDto) {
    if (!MANAGE_ROLES.includes(actingRole)) {
      throw new ForbiddenException('Only owners and admins can invite team members');
    }

    let user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) {
      user = await this.prisma.user.create({ data: { email: dto.email, isActive: false } });
    }

    const existing = await this.prisma.merchantMember.findUnique({
      where: { merchantId_userId: { merchantId, userId: user.id } },
    });
    if (existing) {
      throw new ConflictException('User is already a member of this merchant');
    }

    return this.prisma.merchantMember.create({
      data: { merchantId, userId: user.id, role: dto.role },
    });
  }

  async removeMember(merchantId: string, actingRole: UserRole, memberId: string) {
    if (!MANAGE_ROLES.includes(actingRole)) {
      throw new ForbiddenException('Only owners and admins can remove team members');
    }
    const member = await this.prisma.merchantMember.findFirst({ where: { id: memberId, merchantId } });
    if (!member) throw new NotFoundException('Member not found');
    if (member.role === 'OWNER') {
      throw new ForbiddenException('Cannot remove the merchant owner');
    }
    return this.prisma.merchantMember.delete({ where: { id: memberId } });
  }

  // ── Stores ────────────────────────────────────────────────────────

  async listStores(merchantId: string) {
    return this.prisma.store.findMany({
      where: { merchantId },
      include: { wooStore: true, shopifyStore: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Creates the Store shell and issues its API key. The raw key is
   * returned exactly once in this response — the dashboard must show it
   * to the merchant immediately ("copy this into the WordPress plugin
   * settings page") since only the hash is persisted from this point on.
   */
  async createStore(merchantId: string, dto: CreateStoreDto) {
    const { key, hash, prefix } = generateApiKey();
    const secret = generateApiKey(); // reused helper for a second random secret

    const store = await this.prisma.store.create({
      data: {
        merchantId,
        name: dto.name,
        apiKeyHash: hash,
        apiKeyPrefix: prefix,
        secretHash: secret.hash,
      },
    });

    return { store, apiKey: key, apiSecret: secret.key };
  }

  async regenerateApiKey(merchantId: string, storeId: string) {
    const store = await this.prisma.store.findFirst({ where: { id: storeId, merchantId } });
    if (!store) throw new NotFoundException('Store not found');

    const { key, hash, prefix } = generateApiKey();
    await this.prisma.store.update({ where: { id: storeId }, data: { apiKeyHash: hash, apiKeyPrefix: prefix } });
    return { apiKey: key };
  }

  async disconnectStore(merchantId: string, storeId: string) {
    const store = await this.prisma.store.findFirst({ where: { id: storeId, merchantId } });
    if (!store) throw new NotFoundException('Store not found');
    return this.prisma.store.update({ where: { id: storeId }, data: { status: 'DISCONNECTED' } });
  }
}
