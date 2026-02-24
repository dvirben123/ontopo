import {
  Controller,
  Get,
  Patch,
  Param,
  Query,
  Req,
  UseGuards,
  Sse,
  MessageEvent,
} from '@nestjs/common';
import { Observable, merge, of } from 'rxjs';
import { NotificationsService } from './notifications.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('notifications')
@UseGuards(JwtAuthGuard)
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Sse('stream')
  async stream(@Req() req: any): Promise<Observable<MessageEvent>> {
    const userId: string = req.user.userId;

    const unreadCount = await this.notificationsService.getUnreadCount(userId);

    const initialEvent: MessageEvent = {
      data: { type: 'init', unreadCount },
      type: 'init',
    } as MessageEvent;

    const liveStream = this.notificationsService.getStream(userId);

    return merge(of(initialEvent), liveStream);
  }

  @Get()
  async getNotifications(@Req() req: any, @Query('userId') queryUserId?: string) {
    const userId: string = queryUserId || req.user.userId;
    return this.notificationsService.findByUser(userId);
  }

  @Patch(':id/read')
  async markAsRead(@Param('id') id: string, @Req() req: any) {
    const userId: string = req.user.userId;
    return this.notificationsService.markAsRead(id, userId);
  }
}
