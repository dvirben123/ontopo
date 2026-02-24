import {
  IsString,
  IsNotEmpty,
  IsIn,
  IsOptional,
  IsObject,
  ValidateIf,
} from 'class-validator';

export class CreateEventDto {
  @IsIn(['user_notification', 'system_alert'])
  type: 'user_notification' | 'system_alert';

  @IsString()
  @IsNotEmpty()
  title: string;

  @IsString()
  @IsNotEmpty()
  message: string;

  @ValidateIf((o) => o.type === 'user_notification')
  @IsString()
  @IsNotEmpty()
  userId?: string;

  @IsOptional()
  @IsObject()
  payload?: Record<string, any>;
}
