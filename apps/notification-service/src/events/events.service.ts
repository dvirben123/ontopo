import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { KafkaProducerService } from '../kafka/kafka-producer.service';
import { CreateEventDto } from './create-event.dto';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private readonly topic = process.env.KAFKA_TOPIC || 'notifications.v1';

  constructor(private readonly kafkaProducer: KafkaProducerService) {}

  async publishEvent(dto: CreateEventDto): Promise<{ status: string; messageId: string }> {
    const messageId = randomUUID();
    const event = {
      ...dto,
      messageId,
      timestamp: new Date().toISOString(),
    };

    await this.kafkaProducer.produce(this.topic, event, messageId);
    this.logger.log(`Published event: type=${dto.type}, userId=${dto.userId || 'broadcast'}, messageId=${messageId}`);

    return { status: 'published', messageId };
  }
}
