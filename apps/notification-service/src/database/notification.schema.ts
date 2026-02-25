import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export type NotificationDocument = HydratedDocument<Notification>;

@Schema({
  collection: 'notifications',
  timestamps: { createdAt: 'createdAt', updatedAt: false },
  toJSON: {
    virtuals: true,
    transform: (_doc: unknown, ret: Record<string, unknown>) => {
      ret['id'] = (ret['_id'] as { toString(): string }).toString();
      delete ret['_id'];
      delete ret['__v'];
    },
  },
})
export class Notification {
  @Prop({ type: String, default: null })
  userId: string | null;

  @Prop({ type: String, default: null })
  messageId: string | null;

  @Prop({ required: true, enum: ['user_notification', 'system_alert'] })
  type: 'user_notification' | 'system_alert';

  @Prop({ required: true })
  title: string;

  @Prop({ required: true })
  message: string;

  @Prop({ type: Object, default: null })
  payload: Record<string, any> | null;

  @Prop({ default: false })
  isRead: boolean;
}

export const NotificationSchema = SchemaFactory.createForClass(Notification);

NotificationSchema.index({ userId: 1, createdAt: -1 });
NotificationSchema.index({ type: 1, createdAt: -1 });
NotificationSchema.index(
  { userId: 1, createdAt: -1 },
  { partialFilterExpression: { isRead: false } },
);
// Deduplication: sparse unique index so null messageIds are excluded
NotificationSchema.index({ messageId: 1 }, { unique: true, sparse: true });
