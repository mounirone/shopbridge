import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';

async function bootstrap() {
  // rawBody: true exposes request.rawBody (Buffer) on every request without
  // disabling the JSON body parser for the rest of the app — required so
  // WebhooksController can verify Shopify's HMAC signature over the exact
  // bytes Shopify sent, not a re-serialized JSON.parse() of them.
  const app = await NestFactory.create(AppModule, { bufferLogs: true, rawBody: true });

  app.use(helmet());
  app.enableCors({
    origin: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
    credentials: true,
  });

  // Global validation — every DTO is whitelisted/transformed; unknown
  // properties are stripped rather than silently accepted.
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  app.useGlobalFilters(new HttpExceptionFilter());

  // Global auth guard — see JwtAuthGuard for the @Public() opt-out pattern.
  const reflector = app.get(Reflector);
  app.useGlobalGuards(new JwtAuthGuard(reflector));

  app.setGlobalPrefix('v1', {
    exclude: ['health'],
  });

  const config = new DocumentBuilder()
    .setTitle('ShopBridge API')
    .setDescription('WooCommerce ↔ Shopify Checkout bridge — control plane API')
    .setVersion('1.0')
    .addBearerAuth()
    .addApiKey({ type: 'apiKey', name: 'X-ShopBridge-Api-Key', in: 'header' }, 'store-api-key')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  console.log(`ShopBridge API listening on :${port} — docs at /docs`);
}
bootstrap();
