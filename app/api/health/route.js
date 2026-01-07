import { NextResponse } from 'next/server';

export async function GET() {
  // Backend ဆာဗာ အလုပ်လုပ်ကြောင်း အတည်ပြုစာ
  return NextResponse.json({ status: 'ok', message: 'Pong' }, { status: 200 });
}