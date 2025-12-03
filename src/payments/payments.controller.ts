// payments/payments.controller.ts
import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { PaymentsService } from './payments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('api/payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(private paymentsService: PaymentsService) {}

  @Get()
  async getPayments(
    @Query('status') status?: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.paymentsService.getPayments(status, page, limit);
  }

  @Get(':id')
  async getPayment(@Param('id') id: string) {
    return this.paymentsService.getPayment(id);
  }

  @Post(':id/approve')
  async approvePayment(
    @Param('id') id: string,
    @Body('adminUsername') adminUsername: string,
  ) {
    return this.paymentsService.approvePayment(id, adminUsername);
  }

  @Post(':id/reject')
  async rejectPayment(
    @Param('id') id: string,
    @Body('adminUsername') adminUsername: string,
    @Body('reason') reason: string,
  ) {
    return this.paymentsService.rejectPayment(id, adminUsername, reason);
  }
}

// payments/payments.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BotService } from '../bot/bot.service';

@Injectable()
export class PaymentsService {
  constructor(
    private prisma: PrismaService,
    private botService: BotService,
  ) {}

  async getPayments(status?: string, page: number = 1, limit: number = 20) {
    const where = status ? { status } : {};
    
    const [payments, total] = await Promise.all([
      this.prisma.payment.findMany({
        where,
        include: { user: true },
        skip: (page - 1) * limit,
        take: limit,
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.payment.count({ where }),
    ]);

    return {
      data: payments,
      meta: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getPayment(id: string) {
    return this.prisma.payment.findUnique({
      where: { id },
      include: { user: true },
    });
  }

  async approvePayment(id: string, adminUsername: string) {
    return this.botService.approvePayment(id, adminUsername);
  }

  async rejectPayment(id: string, adminUsername: string, reason: string) {
    return this.botService.rejectPayment(id, adminUsername, reason);
  }
}