import { Body, Controller, Post } from '@nestjs/common';
import { CalculateDto } from '../settlement/dto/calculate.dto';
import { SettlementService } from '../settlement/settlement.service';

// 계산만 하고 저장은 하지 않는다(미리보기). 저장은 POST /history에서 한다.
@Controller('calculate')
export class CalculateController {
  constructor(private readonly settlementService: SettlementService) {}

  @Post()
  calculate(@Body() dto: CalculateDto) {
    return this.settlementService.calculateGolfCoins(dto);
  }
}
