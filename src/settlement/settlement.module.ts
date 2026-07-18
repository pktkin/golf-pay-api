import { Module } from '@nestjs/common';
import { SettlementService } from './settlement.service';

// CalculateModule(미리보기)과 HistoryModule(저장) 둘 다 이 서비스를 쓴다.
// 둘이 서로를 직접 참조하면 순환 의존성이 생기므로, 공통 로직을 이 모듈로 분리했다.
@Module({
  providers: [SettlementService],
  exports: [SettlementService],
})
export class SettlementModule {}
