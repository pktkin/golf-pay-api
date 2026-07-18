import { Module } from '@nestjs/common';
import { SettlementModule } from '../settlement/settlement.module';
import { CalculateController } from './calculate.controller';

@Module({
  imports: [SettlementModule],
  controllers: [CalculateController],
})
export class CalculateModule {}
