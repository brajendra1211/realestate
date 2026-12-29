import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { getAgentByCode } from "@/lib/agent";
import { isAgentShopUnlocked, getAgentShopUnlockFee, maskPhone, shopListing } from "@/lib/agentShopUnlock";
import { getRazorpayKeyId } from "@/lib/razorpay";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ agentCode: string }> }
) {
  const { agentCode } = await context.params;
  const agent = await getAgentByCode(agentCode);

  if (!agent || !agent.agentCode) {
    return NextResponse.json({ error: "Channel Partner not found" }, { status: 404 });
  }

  const session = await auth();
  // Never by a phone number in the address: anyone who knows a buyer's number could open the shop with it.
  const isUnlocked = await isAgentShopUnlocked(agent.id, session?.user);

  const payload = {
    isUnlocked,
    unlockAmount: await getAgentShopUnlockFee(),
    razorpayKeyId: getRazorpayKeyId(),
    agent: {
      agentCode: agent.agentCode,
      name: agent.user.name,
      shopName: agent.shopName,
      shopAddress: agent.shopAddress,
      city: agent.city,
      phone: isUnlocked ? (agent.user.phone || agent.alternatePhone || "") : maskPhone(agent.user.phone),
      alternatePhone: isUnlocked ? agent.alternatePhone : null,
      whatsappNumber: isUnlocked ? (agent.user.identity?.whatsappNumber || agent.user.phone) : null,
      logoUrl: agent.user.identity?.logoUrl,
      primeStatus: agent.primeStatus,
      yearsExperience: agent.yearsExperience,
      staffCount: agent.staffCount,
      reraNumber: agent.reraNumber,
      ratingAvg: agent.ratingAvg,
      ratingCount: agent.ratings.length,
    },
    // When unlocked: return full listings with addresses; when locked: return preview listings with protected addresses
    listings: agent.listings.map((l) => shopListing(l, isUnlocked)),
  };

  return NextResponse.json(payload);
}
