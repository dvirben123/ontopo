import { Module } from '@nestjs/common';
import { MonitorController } from './monitor.controller';
import { AuthModule } from '../auth/auth.module';

@Module({
  imports: [AuthModule],
  controllers: [MonitorController],
})
export class MonitorModule {}
