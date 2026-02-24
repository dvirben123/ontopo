import { Global, Module } from '@nestjs/common';
import { KafkaProducerService } from './kafka-producer.service';
import { KafkaConsumerService } from './kafka-consumer.service';
import { KafkaMonitorService } from './kafka-monitor.service';

@Global()
@Module({
  providers: [KafkaProducerService, KafkaConsumerService, KafkaMonitorService],
  exports: [KafkaProducerService, KafkaConsumerService, KafkaMonitorService],
})
export class KafkaModule {}
