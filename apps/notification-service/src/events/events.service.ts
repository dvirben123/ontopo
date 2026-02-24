import { Injectable, Logger } from '@nestjs/common';
import { KafkaProducerService } from '../kafka/kafka-producer.service';
import { CreateEventDto } from './create-event.dto';

@Injectable()
export class EventsService {
  private readonly logger = new Logger(EventsService.name);
  private readonly topic = process.env.KAFKA_TOPIC || 'notifications.v1';

  constructor(private readonly kafkaProducer: KafkaProducerService) {}

  async publishEvent(dto: CreateEventDto): Promise<{ status: string }> {
    const event = {
      ...dto,
      timestamp: new Date().toISOString(),
    };

    await this.kafkaProducer.produce(this.topic, event);
    this.logger.log(`Published event: type=${dto.type}, userId=${dto.userId || 'broadcast'}`);

    return { status: 'published' };
  }
}
