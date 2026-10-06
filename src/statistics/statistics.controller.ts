import { Controller, Get } from '@nestjs/common';
import { HistoryRepository } from '../history/history.repository';
import { StatisticsSummary } from '../types/domain';

@Controller('statistics')
export class StatisticsController {
  constructor(private readonly historyRepository: HistoryRepository) {}

  // 버디/더블파 집계에 홀별 스코어가 필요해서 목록이 아니라 상세(rounds 포함)를 전부 가져온다.
  @Get()
  async getStatistics(): Promise<StatisticsSummary> {
    const records = await this.historyRepository.findAllDetailed();

    const byPlayer = new Map<string, StatisticsSummary['byPlayer'][number]>();
    const courses = new Map<string, StatisticsSummary['topCourses'][number]>();
    const courseOf = (courseName: string) => {
      let course = courses.get(courseName);
      if (!course) {
        course = { courseName, count: 0, lastPlayedAt: null };
        courses.set(courseName, course);
      }
      return course;
    };

    for (const record of records) {
      for (const courseName of record.courseNames) {
        courseOf(courseName).count += 1;
      }

      // 최근 라운딩 날짜는 라운드 원본(rounds)에만 있다.
      for (const round of record.rounds ?? []) {
        const course = courseOf(round.courseName);
        if (!course.lastPlayedAt || round.playedAt > course.lastPlayedAt) {
          course.lastPlayedAt = round.playedAt;
        }
      }

      // 라운드 홀별 스코어에서 참가자 본인이 직접 기록한 버디 이하/더블파 이상 홀 수를 센다.
      // (settlement.service.ts의 더블파 판정과 동일한 기준: playScore >= 그 홀의 par)
      const birdieOrBetterByUser = new Map<string, number>();
      const doubleParByUser = new Map<string, number>();
      for (const round of record.rounds) {
        for (const player of round.players) {
          const birdies = player.playScores.filter((score) => score <= -1).length;
          const doubleParHoles = player.playScores.filter((score, hole) => score >= round.baseScores[hole]).length;
          birdieOrBetterByUser.set(player.userId, (birdieOrBetterByUser.get(player.userId) ?? 0) + birdies);
          doubleParByUser.set(player.userId, (doubleParByUser.get(player.userId) ?? 0) + doubleParHoles);
        }
      }

      for (const result of record.results) {
        const existing = byPlayer.get(result.userId);
        const birdieOrBetterCount = birdieOrBetterByUser.get(result.userId) ?? 0;
        const doubleParCount = doubleParByUser.get(result.userId) ?? 0;

        if (existing) {
          existing.netAmount += result.amount;
          existing.roundCount += 1;
          existing.holdemTotal += result.holdem;
          existing.karaokeTotal += result.karaoke;
          existing.billiardsTotal += result.billiards;
          existing.etcTotal += result.etc;
          existing.birdieOrBetterCount += birdieOrBetterCount;
          existing.doubleParCount += doubleParCount;
        } else {
          byPlayer.set(result.userId, {
            userId: result.userId,
            userName: result.userName,
            netAmount: result.amount,
            roundCount: 1,
            holdemTotal: result.holdem,
            karaokeTotal: result.karaoke,
            billiardsTotal: result.billiards,
            etcTotal: result.etc,
            birdieOrBetterCount,
            doubleParCount,
          });
        }
      }
    }

    const byPlayerList = Array.from(byPlayer.values()).sort((a, b) => b.netAmount - a.netAmount);
    const topCourses = Array.from(courses.values()).sort(
      (a, b) =>
        (b.lastPlayedAt ?? '').localeCompare(a.lastPlayedAt ?? '') || a.courseName.localeCompare(b.courseName, 'ko')
    );
    const timeline = records.map((record) => ({
      id: record.id,
      createdAt: record.createdAt,
      results: record.results.map((result) => ({
        userId: result.userId,
        userName: result.userName,
        amount: result.amount,
      })),
    }));

    return {
      totalRounds: records.length,
      totalAmountSettled: records.reduce(
        (sum, record) => sum + record.results.reduce((s, r) => s + Math.max(r.amount, 0), 0),
        0
      ),
      byPlayer: byPlayerList,
      topWinner: byPlayerList.length > 0 ? pickPlayerAmount(byPlayerList[0]) : null,
      topLoser: byPlayerList.length > 0 ? pickPlayerAmount(byPlayerList[byPlayerList.length - 1]) : null,
      topCourses,
      timeline,
    };
  }
}

function pickPlayerAmount(player: StatisticsSummary['byPlayer'][number]) {
  return { userId: player.userId, userName: player.userName, netAmount: player.netAmount };
}
