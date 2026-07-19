import { Injectable } from '@nestjs/common';
import { HttpError } from '../types/api';
import {
  CalculateRequest,
  GolfCoinsResult,
  GolfzoneRound,
  PlayerAdjustment,
  SaveSettlementRequest,
  SettlementResult,
} from '../types/domain';

const EMPTY_ADJUSTMENT: Omit<PlayerAdjustment, 'userId'> = {
  holdem: 0,
  karaoke: 0,
  billiards: 0,
  etc: 0,
};

interface GolfCoins {
  userId: string;
  userName: string;
  coins: number;
}

@Injectable()
export class SettlementService {
  // 라운드 하나에서 각 홀마다, 그 홀에서 "누구든" 버디 이하(스코어 -1 이하)를 기록했는지 여부.
  // 버디더블은 특정 상대와의 비교가 아니라 그 라운드에 참가한 전원에게 동일하게 적용된다.
  private findBirdieHoles(round: GolfzoneRound): boolean[] {
    return round.baseScores.map((_par, hole) =>
      round.players.some((player) => player.playScores[hole] <= -1)
    );
  }

  // 참가자 한 명의 라운드 코인 = 기본코인 + 홀별 스코어 합(못 칠수록 큰 양수).
  // - doubleParPenalty: 더블파(스코어가 기준타수 이상, 즉 실타수가 기준타수의 2배 이상)인 홀은 본인 스코어 x2
  // - birdieDouble: 그 홀에서 누구든 버디 이하를 기록했다면, 그 홀은 나를 포함한 전원 스코어 x2
  // - 한 홀에 두 조건이 동시에 해당해도(예: 버디 나온 홀에서 본인이 더블파) x4가 아니라 x2만 적용한다.
  private calculatePlayerRoundCoins(
    round: GolfzoneRound,
    playScores: number[],
    birdieHoles: boolean[],
    options: { baseCoinPerGame: number; birdieDouble: boolean; doubleParPenalty: boolean }
  ): number {
    let coins = options.baseCoinPerGame;

    for (let hole = 0; hole < round.baseScores.length; hole++) {
      const par = round.baseScores[hole];
      let value = playScores[hole];

      // 더블파 페널티와 버디더블이 같은 홀에 동시에 해당해도 중복 적용하지 않고 한 번만 *2.
      const isDoubleParForPlayer = options.doubleParPenalty && value >= par;
      const isBirdieHole = options.birdieDouble && birdieHoles[hole];
      if (isDoubleParForPlayer || isBirdieHole) {
        value *= 2;
      }

      coins += value;
    }

    return coins;
  }

  private computeGolfCoins(request: CalculateRequest): GolfCoins[] {
    const { rounds, baseCoinPerGame, birdieDouble, doubleParPenalty } = request;

    if (!rounds || rounds.length === 0) {
      throw new HttpError(400, '정산할 라운드를 최소 1개 이상 선택해야 합니다');
    }

    const coinsByUserId = new Map<string, number>();
    const userNameById = new Map<string, string>();

    for (const round of rounds) {
      if (round.players.length < 2) {
        throw new HttpError(400, `라운드(${round.roundId})에 참가자가 2명 미만입니다`);
      }

      const birdieHoles = this.findBirdieHoles(round);

      for (const player of round.players) {
        userNameById.set(player.userId, player.userName);
        const roundCoins = this.calculatePlayerRoundCoins(round, player.playScores, birdieHoles, {
          baseCoinPerGame,
          birdieDouble,
          doubleParPenalty,
        });
        const prevCoins = coinsByUserId.get(player.userId) ?? 0;
        coinsByUserId.set(player.userId, prevCoins + roundCoins);
      }
    }

    return Array.from(coinsByUserId.entries()).map(([userId, coins]) => ({
      userId,
      userName: userNameById.get(userId) ?? userId,
      coins,
    }));
  }

  // POST /calculate - 미리보기. 골프 코인만 계산한다. 홀덤/노래방/당구/기타는 단순 덧셈이라
  // 프론트에서 이 결과의 coins에 바로 더해서 쓰면 되므로 여기서는 다루지 않는다.
  calculateGolfCoins(request: CalculateRequest): GolfCoinsResult[] {
    const golfCoins = this.computeGolfCoins(request);

    // finalAmount는 코인당 환산액이 아니라 분배할 전체 팟머니 - 각자 코인 비중만큼 나눠 받는다.
    const totalCoins = golfCoins.reduce((sum, player) => sum + player.coins, 0);
    if (totalCoins === 0) {
      throw new HttpError(400, '전체 코인 합이 0이라 금액을 분배할 수 없습니다');
    }

    return golfCoins.map((player) => ({
      userId: player.userId,
      userName: player.userName,
      coins: player.coins,
      amount: Math.round((request.finalAmount * player.coins) / totalCoins / 100) * 100,
    }));
  }

  // POST /history - 저장. 골프 코인 + 골프 외 수동 조정(홀덤/노래방/당구/기타)을 합쳐서
  // 최종 코인/금액을 계산한다. adjustments는 검증할 원본이 없는 수동 입력값이라 그대로 믿고 쓴다.
  calculateSettlement(request: SaveSettlementRequest): SettlementResult[] {
    const golfCoins = this.computeGolfCoins(request);
    const golfCoinsByUserId = new Map(golfCoins.map((player) => [player.userId, player]));

    const adjustmentByUserId = new Map<string, PlayerAdjustment>();
    for (const adjustment of request.adjustments ?? []) {
      if (!golfCoinsByUserId.has(adjustment.userId)) {
        throw new HttpError(
          400,
          `adjustments의 userId(${adjustment.userId})가 rounds 참가자 목록에 없습니다`
        );
      }
      adjustmentByUserId.set(adjustment.userId, adjustment);
    }

    const totalCoinsByUserId = new Map<string, number>();
    for (const player of golfCoins) {
      const adjustment = adjustmentByUserId.get(player.userId) ?? EMPTY_ADJUSTMENT;
      const adjustmentSum = adjustment.holdem + adjustment.karaoke + adjustment.billiards + adjustment.etc;
      totalCoinsByUserId.set(player.userId, player.coins + adjustmentSum);
    }

    const totalCoins = Array.from(totalCoinsByUserId.values()).reduce((sum, coins) => sum + coins, 0);
    if (totalCoins === 0) {
      throw new HttpError(400, '전체 코인 합이 0이라 금액을 분배할 수 없습니다');
    }

    return golfCoins.map((player) => {
      const adjustment = adjustmentByUserId.get(player.userId) ?? EMPTY_ADJUSTMENT;
      const coins = totalCoinsByUserId.get(player.userId) ?? player.coins;
      return {
        userId: player.userId,
        userName: player.userName,
        golfCoins: player.coins,
        holdem: adjustment.holdem,
        karaoke: adjustment.karaoke,
        billiards: adjustment.billiards,
        etc: adjustment.etc,
        etcMemo: adjustment.etcMemo,
        coins,
        amount: Math.round((request.finalAmount * coins) / totalCoins / 100) * 100, // 백원 단위로 반올림
      };
    });
  }
}
