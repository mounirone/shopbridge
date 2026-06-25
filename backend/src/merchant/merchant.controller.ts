import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { MerchantService } from './merchant.service';
import { InviteMemberDto } from './dto/invite-member.dto';
import { CreateStoreDto } from './dto/create-store.dto';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';

@ApiTags('merchant')
@Controller('merchant')
export class MerchantController {
  constructor(private merchant: MerchantService) {}

  @Get('me')
  getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.merchant.getProfile(user.merchantId);
  }

  @Patch('me')
  updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: { name?: string; billingEmail?: string }) {
    return this.merchant.updateProfile(user.merchantId, dto);
  }

  @Get('members')
  listMembers(@CurrentUser() user: AuthenticatedUser) {
    return this.merchant.listMembers(user.merchantId);
  }

  @Post('members')
  inviteMember(@CurrentUser() user: AuthenticatedUser, @Body() dto: InviteMemberDto) {
    return this.merchant.inviteMember(user.merchantId, user.role as any, dto);
  }

  @Delete('members/:id')
  removeMember(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.merchant.removeMember(user.merchantId, user.role as any, id);
  }

  @Get('stores')
  listStores(@CurrentUser() user: AuthenticatedUser) {
    return this.merchant.listStores(user.merchantId);
  }

  @Post('stores')
  createStore(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateStoreDto) {
    return this.merchant.createStore(user.merchantId, dto);
  }

  @Post('stores/:id/regenerate-key')
  regenerateKey(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.merchant.regenerateApiKey(user.merchantId, id);
  }

  @Delete('stores/:id')
  disconnectStore(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.merchant.disconnectStore(user.merchantId, id);
  }
}
