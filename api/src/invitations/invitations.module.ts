import { Module } from '@nestjs/common';
import { InvitationsController } from './invitations.controller';
import { JoinController } from './join.controller';
import { InvitationsService } from './invitations.service';

@Module({
  controllers: [InvitationsController, JoinController],
  providers: [InvitationsService],
})
export class InvitationsModule {}
