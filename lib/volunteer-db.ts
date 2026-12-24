import { prisma } from "@/lib/prisma";
import { Volunteer } from "@/types/volunteer";

export function mapPrismaVolunteerToVolunteer(v: any): Volunteer {
  return {
    id: v.displayId || v.id,
    userId: v.userId || "",
    fullName: v.fullName,
    ward: v.ward,
    gender: v.gender,
    age: v.age,
    dob: v.dob || undefined,
    avatar: v.avatar || v.user?.avatar || undefined,
    contact: {
      mobile: v.mobile,
      whatsapp: v.whatsapp,
      area: v.area,
      showPhonePublic: Boolean(v.showPhonePublic),
    },
    emergencyContact: {
      name: v.emergencyName,
      phone: v.emergencyPhone,
      relationship: v.emergencyRelationship,
    },
    languages: Array.isArray(v.languages) ? v.languages : [],
    interests: Array.isArray(v.interests) ? v.interests : [],
    skills: Array.isArray(v.skills) ? v.skills : [],
    otherSkill: v.otherSkill || undefined,
    experience: v.experience,
    bio: v.bio || undefined,
    vehicle: v.vehicle,
    availability: v.availability || {
      days: [],
      slots: [],
      type: "Anytime",
      radius: "Anywhere in Avadi",
    },
    health: {
      bloodGroup: v.bloodGroup,
      willDonateBlood: Boolean(v.willDonateBlood),
      lastDonation: v.lastDonation || undefined,
      fitness: v.fitness || "Yes",
      conditions: v.conditions || undefined,
    },
    guardian: v.guardian || null,
    consents: {
      conduct: Boolean(v.conductConsent),
      directory: Boolean(v.directoryConsent),
      truthful: Boolean(v.truthfulConsent),
    },
    status: v.status || "pending",
    createdAt:
      typeof v.createdAt === "string"
        ? v.createdAt
        : v.createdAt?.toISOString?.() || new Date().toISOString(),
    updatedAt:
      typeof v.updatedAt === "string"
        ? v.updatedAt
        : v.updatedAt?.toISOString?.() || new Date().toISOString(),
  };
}

export function redactVolunteerForGuest(v: Volunteer): Volunteer {
  return {
    ...v,
    userId: "",
    dob: undefined,
    contact: {
      ...v.contact,
      mobile: "",
      whatsapp: "",
      showPhonePublic: false,
    },
    emergencyContact: {
      name: "",
      phone: "",
      relationship: "",
    },
    health: {
      bloodGroup: "",
      willDonateBlood: false,
      fitness: v.health.fitness,
    },
  };
}

export async function getDbVolunteers(): Promise<Volunteer[]> {
  try {
    const list = await prisma.volunteer.findMany({
      include: {
        user: {
          select: {
            avatar: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return list.map(mapPrismaVolunteerToVolunteer);
  } catch (error) {
    console.error("Database query failed in getDbVolunteers:", error);
    throw error;
  }
}
