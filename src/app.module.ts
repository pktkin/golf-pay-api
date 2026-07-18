import { Module } from '@nestjs/common';
import { CalculateModule } from './calculate/calculate.module';
import { HealthModule } from './health/health.module';
import { HistoryModule } from './history/history.module';
import { RoundsModule } from './rounds/rounds.module';
import { StatisticsModule } from './statistics/statistics.module';
import { SupabaseModule } from './supabase/supabase.module';

@Module({
  imports: [SupabaseModule, HealthModule, HistoryModule, RoundsModule, CalculateModule, StatisticsModule],
})
export class AppModule {}
