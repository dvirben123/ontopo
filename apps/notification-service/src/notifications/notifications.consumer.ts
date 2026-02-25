import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { KafkaConsumerService } from '../kafka/kafka-consumer.service';
import { KafkaMonitorService } from '../kafka/kafka-monitor.service';
import { NotificationsService, NotificationEvent } from './notifications.service';

@Injectable()
export class NotificationsConsumer implements OnModuleInit {
  private readonly logger = new Logger(NotificationsConsumer.name);
  private readonly topic = process.env.KAFKA_TOPIC || 'notifications.v1';

  constructor(
    private readonly kafkaConsumer: KafkaConsumerService,
    private readonly kafkaMonitor: KafkaMonitorService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async onModuleInit() {
    await new Promise((res) => setTimeout(res, 2000));

    try {
      await this.kafkaConsumer.subscribe(
        this.topic,
        async (message: NotificationEvent) => {
          // Emit consumed event to monitor before saving
          this.kafkaMonitor.emit({
            action: 'consumed',
            topic: this.topic,
            type: message.type,
            userId: message.userId,
            title: message.title,
            message: message.message,
          });

          const saved = await this.notificationsService.saveNotification(message);
          if (!saved) return; // duplicate — already logged inside saveNotification
        },
      );
      this.logger.log(`Subscribed to topic: ${this.topic}`);
    } catch (error) {
      this.logger.error(`Failed to subscribe to topic: ${error.message}`);
    }
  }
}
