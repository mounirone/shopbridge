import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import { CurrentUser, AuthenticatedUser } from '../common/decorators/current-user.decorator';

@ApiTags('inventory')
@Controller('inventory')
export class InventoryController {
  constructor(private inventory: InventoryService) {}

  @Get()
  listLogs(
    @CurrentUser() user: AuthenticatedUser,
    @Query('storeId') storeId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.inventory.listLogs(user.merchantId, storeId, {
      page: page ? parseInt(page, 10) : undefined,
      pageSize: pageSize ? parseInt(pageSize, 10) : undefined,
    });
  }

  @Get('diffs')
  getStockDiffs(@CurrentUser() user: AuthenticatedUser, @Query('storeId') storeId: string) {
    return this.inventory.getStockDiffs(user.merchantId, storeId);
  }

  @Get('health')
  getSyncHealth(@CurrentUser() user: AuthenticatedUser, @Query('storeId') storeId: string) {
    return this.inventory.getSyncHealth(user.merchantId, storeId);
  }
}
