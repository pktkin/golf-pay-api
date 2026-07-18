import { Module } from '@nestjs/common';
import { HistoryModule } from '../history/history.module';
import { StatisticsController } from './statistics.controller';

@Module({
  imports: [HistoryModule],
  controllers: [StatisticsController],
})
export class StatisticsModule {}
