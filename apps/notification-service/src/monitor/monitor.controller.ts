import { Controller, Get, UseGuards, Sse, MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { KafkaMonitorService } from '../kafka/kafka-monitor.service';

@Controller('kafka')
@UseGuards(JwtAuthGuard)
export class MonitorController {
  constructor(private readonly kafkaMonitorService: KafkaMonitorService) {}

  @Sse('monitor')
  stream(): Observable<MessageEvent> {
    return this.kafkaMonitorService.getStream().pipe(
      map((event) => ({ data: event } as MessageEvent)),
    );
  }
}
