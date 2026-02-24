import { Injectable } from '@nestjs/common';
import { Subject, Observable } from 'rxjs';

export interface KafkaActivityEvent {
  id: string;
  action: 'produced' | 'consumed';
  topic: string;
  type: 'user_notification' | 'system_alert';
  userId?: string;
  title: string;
  message: string;
  timestamp: string;
}

@Injectable()
export class KafkaMonitorService {
  private readonly subject = new Subject<KafkaActivityEvent>();

  emit(event: Omit<KafkaActivityEvent, 'id' | 'timestamp'>): void {
    this.subject.next({
      ...event,
      id: Math.random().toString(36).slice(2, 10),
      timestamp: new Date().toISOString(),
    });
  }

  getStream(): Observable<KafkaActivityEvent> {
    return this.subject.asObservable();
  }
}
