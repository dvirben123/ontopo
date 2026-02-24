import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Kafka, Consumer, EachMessagePayload } from 'kafkajs';

type MessageHandler = (message: Record<string, any>) => Promise<void>;

@Injectable()
export class KafkaConsumerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaConsumerService.name);
  private consumer: Consumer;
  private handlers: Map<string, MessageHandler> = new Map();
  private isConnected = false;

  async onModuleInit() {
    const kafka = new Kafka({
      clientId: 'notification-service-consumer',
      brokers: (process.env.KAFKA_BROKERS || 'redpanda:9092').split(','),
      retry: {
        initialRetryTime: 1000,
        retries: 10,
      },
    });

    this.consumer = kafka.consumer({
      groupId: 'notification-service-group',
    });

    await this.connectWithRetry();
  }

  private async connectWithRetry(retries = 10, delay = 3000): Promise<void> {
    for (let i = 0; i < retries; i++) {
      try {
        await this.consumer.connect();
        this.isConnected = true;
        this.logger.log('Kafka consumer connected');
        return;
      } catch (error) {
        this.logger.warn(`Kafka consumer connection attempt ${i + 1} failed: ${error.message}`);
        if (i < retries - 1) {
          await new Promise((res) => setTimeout(res, delay));
        }
      }
    }
    this.logger.error('Failed to connect Kafka consumer after all retries');
  }

  async subscribe(topic: string, handler: MessageHandler): Promise<void> {
    if (!this.isConnected) {
      throw new Error('Kafka consumer not connected');
    }

    this.handlers.set(topic, handler);

    await this.consumer.subscribe({ topic, fromBeginning: false });

    await this.consumer.run({
      eachMessage: async (payload: EachMessagePayload) => {
        const { topic: msgTopic, message } = payload;
        const handler = this.handlers.get(msgTopic);
        if (handler && message.value) {
          try {
            const parsed = JSON.parse(message.value.toString());
            await handler(parsed);
          } catch (error) {
            this.logger.error(`Error processing message from ${msgTopic}: ${error.message}`);
          }
        }
      },
    });
  }

  async onModuleDestroy() {
    if (this.isConnected) {
      await this.consumer.disconnect();
    }
  }
}
