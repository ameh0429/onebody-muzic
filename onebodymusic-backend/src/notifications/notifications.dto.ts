import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsString, Matches, Max, MaxLength, Min, registerDecorator, ValidationOptions } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
export class NotificationQuery {
  @Type(() => Number) @IsInt() @Min(1) @Max(1000000) page = 1;
}
export class NotificationPreferences {
  @ApiProperty() @IsBoolean() rehearsals!: boolean;
  @ApiProperty() @IsBoolean() reminders!: boolean;
  @ApiProperty() @IsBoolean() push!: boolean;
}

function isSupportedPushEndpoint(value: unknown): boolean {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try {
    const endpoint = new URL(value);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password || !endpoint.pathname || endpoint.hostname.endsWith('.')) return false;
    const host = endpoint.hostname.toLowerCase();
    return host === 'fcm.googleapis.com'
      || host === 'updates.push.services.mozilla.com'
      || host === 'web.push.apple.com'
      || /^[a-z0-9-]+\.notify\.windows\.com$/.test(host);
  } catch {
    return false;
  }
}

function IsSupportedPushEndpoint(options?: ValidationOptions): PropertyDecorator {
  return (target: object, propertyKey: string | symbol) => registerDecorator({
    name: 'isSupportedPushEndpoint',
    target: target.constructor,
    propertyName: propertyKey.toString(),
    options: { message: 'endpoint must be a valid HTTPS push-service URL', ...options },
    validator: { validate: isSupportedPushEndpoint },
  });
}

export class PushSubscriptionDto {
  @ApiProperty() @IsString() @MaxLength(2048)
  @IsSupportedPushEndpoint()
  endpoint!: string;
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9_-]{87}=?$/) p256dh!: string;
  @ApiProperty() @IsString() @Matches(/^[A-Za-z0-9_-]{22}={0,2}$/) auth!: string;
}
export class RemovePushDto {
  @ApiProperty() @IsString() @MaxLength(2048) endpoint!: string;
}
