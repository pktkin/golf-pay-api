import { Module } from '@nestjs/common';
import { SettlementModule } from '../settlement/settlement.module';
import { HistoryController } from './history.controller';
import { HistoryRepository, SupabaseHistoryRepository } from './history.repository';

@Module({
  imports: [SettlementModule],
  controllers: [HistoryController],
  providers: [{ provide: HistoryRepository, useClass: SupabaseHistoryRepository }],
  exports: [HistoryRepository],
})
export class HistoryModule {}
