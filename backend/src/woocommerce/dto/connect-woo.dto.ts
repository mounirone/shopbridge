import { IsString, IsUrl } from 'class-validator';

export class ConnectWooDto {
  @IsString()
  storeId: string;

  @IsUrl({ require_tld: false }) // require_tld:false to allow local/staging domains during development
  siteUrl: string;

  @IsString()
  consumerKey: string;

  @IsString()
  consumerSecret: string;
}
