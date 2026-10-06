import { Module } from '@nestjs/common';
import { CourseNotesModule } from '../course-notes/course-notes.module';
import { SettlementModule } from '../settlement/settlement.module';
import { HistoryController } from './history.controller';
import { HistoryRepository, SupabaseHistoryRepository } from './history.repository';

@Module({
  imports: [SettlementModule, CourseNotesModule],
  controllers: [HistoryController],
  providers: [{ provide: HistoryRepository, useClass: SupabaseHistoryRepository }],
  exports: [HistoryRepository],
})
export class HistoryModule {}
