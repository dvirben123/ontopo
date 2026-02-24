import { Body, Controller, Post } from '@nestjs/common';
import { IsString, IsNotEmpty } from 'class-validator';
import { AuthService } from './auth.service';

class TokenDto {
  @IsString()
  @IsNotEmpty()
  userId: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('token')
  getToken(@Body() dto: TokenDto) {
    return this.authService.generateToken(dto.userId);
  }
}
