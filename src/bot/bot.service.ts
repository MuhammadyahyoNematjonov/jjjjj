// bot/bot.service.ts
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Telegraf, Context, Markup } from 'telegraf';
import { PrismaService } from '../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class BotService implements OnModuleInit {
  private bot: Telegraf;

  constructor(
    private prisma: PrismaService,
    private config: ConfigService,
  ) {
    this.bot = new Telegraf(this.config.get('TELEGRAM_BOT_TOKEN'));
  }

  async onModuleInit() {
    this.setupCommands();
    this.bot.launch();
    console.log('Bot ishga tushdi!');
  }

  private setupCommands() {
    // /start komandasi
    this.bot.start(async (ctx) => {
      const telegramId = ctx.from.id.toString();
      
      // Foydalanuvchini bazaga qo'shish
      await this.prisma.user.upsert({
        where: { telegramId },
        update: {
          username: ctx.from.username,
          firstName: ctx.from.first_name,
          lastName: ctx.from.last_name,
        },
        create: {
          telegramId,
          username: ctx.from.username,
          firstName: ctx.from.first_name,
          lastName: ctx.from.last_name,
        },
      });

      const welcomeMessage = `
🎓 **Workshop Dasturiga Xush Kelibsiz!**

📌 **Kimlar uchun mo'ljallangan:**
— Endi boshlamoqchi bo'lganlar (talaba, davlat ishida, uy bekalari)
— Uzumda savdo qiladiganlar
— Oflayndan onlayn sotuvga o'tmoqchi bo'lganlar
— Qo'shimcha daromad biznes boshlamoqchi bo'lganlar

⭐️ **Workshopda nimalar bo'ladi:**
- 5 ta modul darslar
- Yopiq guruh
- Individual konsultatsiya
- Analiz uchun promokod
- Materiallarga dostup

📙 **Workshop modullari:**
1️⃣ Uzumga kirish va 30 kunlik reja
2️⃣ Sotiladigan tovar topish formulasi
3️⃣ "TOP"ga chiqadigan kartochka yaratish
4️⃣ Savdoni oshiradigan 5 ta usul
5️⃣ Qo'shimcha 5 mln daromad topish yo'llari

💵 **Narxi:** 97,000 so'm

👇 To'lov qilish uchun pastdagi tugmani bosing:
      `;

      await ctx.replyWithMarkdownV2(this.escapeMarkdown(welcomeMessage), {
        reply_markup: {
          inline_keyboard: [
            [{ text: '💳 To\'lov qilish', callback_data: 'payment_info' }],
            [{ text: '📊 Statistika', callback_data: 'statistics' }],
          ],
        },
      });
    });

    // To'lov ma'lumotlarini ko'rsatish
    this.bot.action('payment_info', async (ctx) => {
      const paymentMessage = `
💳 **Workshopga qo'shilish uchun to'lov:**

📥 **To'lov miqdori:** 97,000 so'm
🏦 **Karta raqam:** \`9860 1701 1212 7957\`

✅ To'lovni amalga oshirgach, chek rasmini yuboring!

⚠️ **Eslatma:** Chek aniq va o'qilishi kerak bo'lishi shart!
      `;

      await ctx.editMessageText(this.escapeMarkdown(paymentMessage), {
        parse_mode: 'MarkdownV2',
        reply_markup: {
          inline_keyboard: [
            [{ text: '📸 Chekni yuborish', callback_data: 'send_receipt' }],
            [{ text: '⬅️ Orqaga', callback_data: 'back_to_start' }],
          ],
        },
      });
    });

    // Chek yuborish
    this.bot.action('send_receipt', async (ctx) => {
      await ctx.answerCbQuery();
      await ctx.reply(
        '📸 Iltimos, to\'lov chekingizni rasm ko\'rinishida yuboring:',
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '❌ Bekor qilish', callback_data: 'back_to_start' }],
            ],
          },
        }
      );
    });

    // Rasm qabul qilish
    this.bot.on('photo', async (ctx) => {
      const telegramId = ctx.from.id.toString();
      const photo = ctx.message.photo[ctx.message.photo.length - 1];
      const fileId = photo.file_id;

      // Foydalanuvchini topish
      const user = await this.prisma.user.findUnique({
        where: { telegramId },
      });

      if (!user) {
        return ctx.reply('❌ Xatolik! Iltimos, /start bosib qaytadan boshlang.');
      }

      // To'lovni saqlash
      const payment = await this.prisma.payment.create({
        data: {
          userId: user.id,
          receiptImage: fileId,
          status: 'PENDING',
        },
      });

      await ctx.reply(
        `✅ To'lovingiz tekshiruvga yuborildi!\n\nTez orada admin tekshirib, sizga javob beradi.\n\n🔍 To'lov ID: ${payment.id}`,
        {
          reply_markup: {
            inline_keyboard: [
              [{ text: '🏠 Bosh menyu', callback_data: 'back_to_start' }],
            ],
          },
        }
      );

      // Adminga xabar yuborish
      await this.notifyAdmin(payment.id, user, fileId);
    });

    // Orqaga qaytish
    this.bot.action('back_to_start', async (ctx) => {
      await ctx.answerCbQuery();
      ctx.deleteMessage();
      // /start commandni qayta chaqirish
      // @ts-ignore
      return this.bot.handleUpdate({ ...ctx.update, message: { ...ctx.update.callback_query.message, text: '/start' } });
    });
  }

  // Adminga bildirishnoma yuborish
  private async notifyAdmin(paymentId: string, user: any, fileId: string) {
    const adminId = this.config.get('ADMIN_TELEGRAM_ID');
    
    const adminUrl = this.config.get('ADMIN_PANEL_URL');
    const message = `
🔔 **Yangi to'lov!**

👤 **Foydalanuvchi:**
- Ism: ${user.firstName} ${user.lastName || ''}
- Username: @${user.username || 'mavjud emas'}
- Telegram ID: ${user.telegramId}

💵 **Summa:** 97,000 so'm
🆔 **To'lov ID:** ${paymentId}

📊 Admin panel: ${adminUrl}/payments/${paymentId}
    `;

    try {
      await this.bot.telegram.sendPhoto(adminId, fileId, {
        caption: message,
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [
              { text: '✅ Qabul qilish', callback_data: `approve_${paymentId}` },
              { text: '❌ Rad etish', callback_data: `reject_${paymentId}` },
            ],
          ],
        },
      });
    } catch (error) {
      console.error('Admin xabari yuborilmadi:', error);
    }
  }

  // To'lovni tasdiqlash (Admin panel orqali)
  async approvePayment(paymentId: string, adminUsername: string) {
    const payment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'APPROVED',
        reviewedAt: new Date(),
        reviewedBy: adminUsername,
      },
      include: { user: true },
    });

    // Foydalanuvchiga xabar yuborish
    await this.bot.telegram.sendMessage(
      payment.user.telegramId,
      `🎉 **Tabriklaymiz!**\n\nTo'lovingiz qabul qilindi!\n\nYopiq guruhga qo'shilish havolasi: ${this.config.get('WORKSHOP_GROUP_LINK')}`,
      { parse_mode: 'Markdown' }
    );

    return payment;
  }

  // To'lovni rad etish
  async rejectPayment(paymentId: string, adminUsername: string, reason: string) {
    const payment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: 'REJECTED',
        reviewedAt: new Date(),
        reviewedBy: adminUsername,
        rejectionReason: reason,
      },
      include: { user: true },
    });

    // Foydalanuvchiga xabar yuborish
    await this.bot.telegram.sendMessage(
      payment.user.telegramId,
      `❌ **To'lovingiz rad etildi**\n\nSabab: ${reason}\n\nIltimos, to'g'ri chek rasmini qayta yuboring.`,
      { parse_mode: 'Markdown' }
    );

    return payment;
  }

  private escapeMarkdown(text: string): string {
    return text.replace(/[_*[\]()~`>#+\-=|{}.!]/g, '\\$&');
  }
}