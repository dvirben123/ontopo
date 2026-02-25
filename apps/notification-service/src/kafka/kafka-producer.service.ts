import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { Kafka, Producer, Partitioners } from 'kafkajs';
import { KafkaMonitorService } from './kafka-monitor.service';

@Injectable()
export class KafkaProducerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KafkaProducerService.name);
  private producer: Producer;
  private isConnected = false;

  constructor(private readonly kafkaMonitor: KafkaMonitorService) {}

  async onModuleInit() {
    const kafka = new Kafka({
      clientId: 'notification-service-producer',
      brokers: (process.env.KAFKA_BROKERS || 'redpanda:9092').split(','),
      retry: { initialRetryTime: 1000, retries: 10 },
    });

    this.producer = kafka.producer({
      createPartitioner: Partitioners.LegacyPartitioner,
    });

    await this.connectWithRetry();
  }

  private async connectWithRetry(retries = 10, delay = 3000): Promise<void> {
    for (let i = 0; i < retries; i++) {
      try {
        await this.producer.connect();
        this.isConnected = true;
        this.logger.log('Kafka producer connected');
        return;
      } catch (error) {
        this.logger.warn(`Kafka producer connection attempt ${i + 1} failed: ${error.message}`);
        if (i < retries - 1) await new Promise((res) => setTimeout(res, delay));
      }
    }
    this.logger.error('Failed to connect Kafka producer after all retries');
  }

  async produce(topic: string, message: Record<string, any>, key?: string): Promise<void> {
    if (!this.isConnected) throw new Error('Kafka producer not connected');

    await this.producer.send({
      topic,
      messages: [{ key: key ?? null, value: JSON.stringify(message) }],
    });

    // Emit to monitor
    this.kafkaMonitor.emit({
      action: 'produced',
      topic,
      type: message.type,
      userId: message.userId,
      title: message.title,
      message: message.message,
    });
  }

  async onModuleDestroy() {
    if (this.isConnected) await this.producer.disconnect();
  }
}
