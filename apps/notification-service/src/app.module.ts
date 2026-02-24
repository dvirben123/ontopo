import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuthModule } from './auth/auth.module';
import { EventsModule } from './events/events.module';
import { NotificationsModule } from './notifications/notifications.module';
import { KafkaModule } from './kafka/kafka.module';
import { HealthModule } from './health/health.module';
import { MonitorModule } from './monitor/monitor.module';

@Module({
  imports: [
    MongooseModule.forRoot(
      process.env.MONGODB_URI || 'mongodb://localhost:27017/ontopo',
      { serverSelectionTimeoutMS: 30000 },
    ),
    KafkaModule,
    AuthModule,
    EventsModule,
    NotificationsModule,
    MonitorModule,
    HealthModule,
  ],
})
export class AppModule {}
