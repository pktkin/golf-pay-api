import { Controller, Get } from '@nestjs/common';
import { HistoryRepository } from '../history/history.repository';
import { StatisticsSummary } from '../types/domain';

@Controller('statistics')
export class StatisticsController {
  constructor(private readonly historyRepository: HistoryRepository) {}

  @Get()
  async getStatistics(): Promise<StatisticsSummary> {
    const records = await this.historyRepository.findAll();

    const byPlayer = new Map<string, StatisticsSummary['byPlayer'][number]>();

    for (const record of records) {
      for (const result of record.results) {
        const existing = byPlayer.get(result.userId);
        if (existing) {
          existing.netAmount += result.amount;
          existing.roundCount += 1;
        } else {
          byPlayer.set(result.userId, {
            userId: result.userId,
            userName: result.userName,
            netAmount: result.amount,
            roundCount: 1,
          });
        }
      }
    }

    return {
      totalRounds: records.length,
      totalAmountSettled: records.reduce(
        (sum, record) => sum + record.results.reduce((s, r) => s + Math.max(r.amount, 0), 0),
        0
      ),
      byPlayer: Array.from(byPlayer.values()),
    };
  }
}
