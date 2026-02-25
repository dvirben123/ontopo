import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Subject, Observable, filter } from 'rxjs';
import {
  Notification,
  NotificationDocument,
} from '../database/notification.schema';

export interface NotificationEvent {
  type: 'user_notification' | 'system_alert';
  userId?: string;
  title: string;
  message: string;
  payload?: Record<string, any>;
  messageId?: string;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private readonly eventSubject = new Subject<NotificationDocument>();

  constructor(
    @InjectModel(Notification.name)
    private readonly notificationModel: Model<NotificationDocument>,
  ) {}

  async saveNotification(event: NotificationEvent): Promise<NotificationDocument | null> {
    try {
      const saved = await this.notificationModel.create({
        userId: event.userId || null,
        messageId: event.messageId || null,
        type: event.type,
        title: event.title,
        message: event.message,
        payload: event.payload || null,
        isRead: false,
      });
      this.eventSubject.next(saved);
      this.logger.log(`Saved notification id=${saved.id}, type=${saved.type}`);
      return saved;
    } catch (err: any) {
      // MongoDB duplicate key error — message already processed
      if (err?.code === 11000) {
        this.logger.warn(`Duplicate notification skipped: messageId=${event.messageId}`);
        return null;
      }
      throw err;
    }
  }

  getStream(userId: string): Observable<MessageEvent> {
    return new Observable((subscriber) => {
      const subscription = this.eventSubject
        .pipe(
          filter(
            (n) => n.type === 'system_alert' || n.userId === userId,
          ),
        )
        .subscribe({
          next: (notification) => {
            subscriber.next({
              data: notification,
              type: 'notification',
            } as MessageEvent);
          },
          error: (err) => subscriber.error(err),
        });

      return () => subscription.unsubscribe();
    });
  }

  async findByUser(userId: string): Promise<NotificationDocument[]> {
    return this.notificationModel
      .find({ $or: [{ userId }, { type: 'system_alert' }] })
      .sort({ createdAt: -1 })
      .limit(50)
      .exec();
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.notificationModel.countDocuments({
      $or: [
        { userId, isRead: false },
        { type: 'system_alert', isRead: false },
      ],
    });
  }

  async markAsRead(id: string, userId: string): Promise<NotificationDocument> {
    let notification: NotificationDocument | null;
    try {
      notification = await this.notificationModel.findOne({
        $or: [
          { _id: id, userId },
          { _id: id, type: 'system_alert' },
        ],
      });
    } catch {
      throw new BadRequestException(`Invalid notification id: ${id}`);
    }

    if (!notification) {
      throw new NotFoundException(`Notification ${id} not found`);
    }

    notification.isRead = true;
    return notification.save();
  }
}
