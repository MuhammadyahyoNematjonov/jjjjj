// statistics/statistics.controller.ts
import { Controller, Get, UseGuards } from '@nestjs/common';
import { StatisticsService } from './statistics.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('api/statistics')
@UseGuards(JwtAuthGuard)
export class StatisticsController {
  constructor(private statisticsService: StatisticsService) {}

  @Get()
  async getStatistics() {
    return this.statisticsService.getStatistics();
  }

  @Get('chart')
  async getChartData(@Query('period') period: string = '7d') {
    return this.statisticsService.getChartData(period);
  }
}

// statistics/statistics.service.ts
import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class StatisticsService {
  constructor(private prisma: PrismaService) {}

  async getStatistics() {
    const now = new Date();
    const todayStart = new Date(now.setHours(0, 0, 0, 0));
    const weekStart = new Date(now.setDate(now.getDate() - 7));

    const [
      totalUsers,
      newUsersToday,
      newUsersWeek,
      pendingPayments,
      approvedPayments,
      rejectedPayments,
      totalRevenue,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({
        where: { startedAt: { gte: todayStart } },
      }),
      this.prisma.user.count({
        where: { startedAt: { gte: weekStart } },
      }),
      this.prisma.payment.count({
        where: { status: 'PENDING' },
      }),
      this.prisma.payment.count({
        where: { status: 'APPROVED' },
      }),
      this.prisma.payment.count({
        where: { status: 'REJECTED' },
      }),
      this.prisma.payment.count({
        where: { status: 'APPROVED' },
      }),
    ]);

    return {
      totalUsers,
      newUsersToday,
      newUsersWeek,
      pendingPayments,
      approvedPayments,
      rejectedPayments,
      totalRevenue: totalRevenue * 97000,
    };
  }

  async getChartData(period: string) {
    // Grafik uchun ma'lumotlar
    const days = period === '30d' ? 30 : 7;
    const data = [];

    for (let i = days; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);
      date.setHours(0, 0, 0, 0);

      const nextDate = new Date(date);
      nextDate.setDate(nextDate.getDate() + 1);

      const users = await this.prisma.user.count({
        where: {
          startedAt: {
            gte: date,
            lt: nextDate,
          },
        },
      });

      data.push({
        date: date.toISOString().split('T')[0],
        users,
      });
    }

    return data;
  }
}