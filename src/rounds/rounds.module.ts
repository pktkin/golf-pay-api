import { Module } from '@nestjs/common';
import { GolfzoneService } from './golfzone.service';
import { RoundsController } from './rounds.controller';

@Module({
  controllers: [RoundsController],
  providers: [GolfzoneService],
})
export class RoundsModule {}
