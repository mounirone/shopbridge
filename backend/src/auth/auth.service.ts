import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  async register(dto: RegisterDto) {
    const existing = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (existing) throw new ConflictException('An account with this email already exists');

    const passwordHash = await argon2.hash(dto.password);

    // A merchant + its first user + a trialing Starter subscription are
    // created atomically — there is no such thing as a User without a
    // Merchant in this domain model (even solo merchants get one).
    const user = await this.prisma.$transaction(async (tx) => {
      const merchant = await tx.merchant.create({
        data: {
          name: dto.merchantName,
          billingEmail: dto.email,
          subscription: {
            create: {
              plan: 'STARTER',
              status: 'TRIALING',
              trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
              ordersIncludedPerMo: 50,
            },
          },
        },
      });

      const createdUser = await tx.user.create({
        data: {
          email: dto.email,
          passwordHash,
          firstName: dto.firstName,
          lastName: dto.lastName,
          memberships: {
            create: { merchantId: merchant.id, role: 'OWNER', joinedAt: new Date() },
          },
        },
        include: { memberships: true },
      });

      return createdUser;
    });

    return this.issueTokens(user.id, user.email, user.memberships[0].merchantId, 'OWNER');
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { memberships: true },
    });

    if (!user || !user.passwordHash || !(await argon2.verify(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.isActive) {
      throw new UnauthorizedException('This account has been deactivated');
    }

    const primaryMembership = user.memberships[0];
    return this.issueTokens(user.id, user.email, primaryMembership.merchantId, primaryMembership.role);
  }

  async refresh(rawRefreshToken: string) {
    const tokenHash = createHash('sha256').update(rawRefreshToken).digest('hex');
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: { include: { memberships: true } } },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token is invalid or expired');
    }

    // Rotate: revoke the used token and issue a brand new pair. Prevents
    // replay of a stolen-but-already-used refresh token.
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    const membership = stored.user.memberships[0];
    return this.issueTokens(stored.user.id, stored.user.email, membership.merchantId, membership.role);
  }

  async logout(rawRefreshToken: string) {
    const tokenHash = createHash('sha256').update(rawRefreshToken).digest('hex');
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Used by GoogleStrategy callback to find-or-create a user. */
  async findOrCreateGoogleUser(profile: { googleId: string; email: string; firstName: string; lastName: string }) {
    let user = await this.prisma.user.findUnique({
      where: { googleId: profile.googleId },
      include: { memberships: true },
    });

    if (!user) {
      user = await this.prisma.$transaction(async (tx) => {
        const merchant = await tx.merchant.create({
          data: {
            name: `${profile.firstName}'s Store`,
            billingEmail: profile.email,
            subscription: { create: { plan: 'STARTER', status: 'TRIALING' } },
          },
        });
        return tx.user.create({
          data: {
            email: profile.email,
            googleId: profile.googleId,
            provider: 'GOOGLE',
            firstName: profile.firstName,
            lastName: profile.lastName,
            emailVerifiedAt: new Date(),
            memberships: { create: { merchantId: merchant.id, role: 'OWNER', joinedAt: new Date() } },
          },
          include: { memberships: true },
        });
      });
    }

    const membership = user.memberships[0];
    return this.issueTokens(user.id, user.email, membership.merchantId, membership.role);
  }

  private async issueTokens(
    userId: string,
    email: string,
    merchantId: string,
    role: string,
  ): Promise<TokenPair> {
    const accessToken = this.jwt.sign(
      { sub: userId, email, merchantId, role },
      { secret: this.config.get('JWT_ACCESS_SECRET'), expiresIn: this.config.get('JWT_ACCESS_TTL') ?? '15m' },
    );

    const refreshTokenRaw = randomBytes(48).toString('hex');
    const refreshTokenHash = createHash('sha256').update(refreshTokenRaw).digest('hex');

    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash: refreshTokenHash,
        expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      },
    });

    return { accessToken, refreshToken: refreshTokenRaw };
  }
}
