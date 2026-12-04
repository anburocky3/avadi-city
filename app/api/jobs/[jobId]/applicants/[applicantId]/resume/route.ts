import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifyAuthToken } from "@/lib/auth";
import { isSafeRemoteStorageUrl } from "@/lib/api-utils";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ jobId: string; applicantId: string }> }
) {
  try {
    const { jobId, applicantId } = await params;
    const { searchParams } = new URL(request.url);
    const isDownload = searchParams.get("download") === "true";

    if (!jobId || !applicantId) {
      return NextResponse.json(
        { success: false, message: "Job ID and Applicant ID are required." },
        { status: 400 }
      );
    }

    // 1. Authenticate user from session cookie
    const cookieStore = await cookies();
    const token = cookieStore.get("avadi_session")?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, message: "Authentication required to view resumes." },
        { status: 401 }
      );
    }

    const session = await verifyAuthToken(token);
    if (!session?.userId) {
      return NextResponse.json(
        { success: false, message: "Invalid or expired session. Please log in again." },
        { status: 401 }
      );
    }

    // 2. Verify job ownership
    const job = await prisma.jobVacancy.findUnique({
      where: { id: jobId },
      select: { id: true, ownerId: true },
    });

    if (!job) {
      return NextResponse.json(
        { success: false, message: "Job vacancy not found." },
        { status: 404 }
      );
    }

    if (job.ownerId !== session.userId) {
      return NextResponse.json(
        {
          success: false,
          message: "Forbidden: You do not have permission to view resumes for this job vacancy.",
        },
        { status: 403 }
      );
    }

    // 3. Fetch application record
    const application = await prisma.jobApplication.findUnique({
      where: { id: applicantId },
      select: {
        id: true,
        jobId: true,
        resumeUrl: true,
        resumeFileName: true,
      },
    });

    if (!application || application.jobId !== job.id) {
      return NextResponse.json(
        { success: false, message: "Application record not found for this job." },
        { status: 404 }
      );
    }

    if (!application.resumeUrl) {
      return NextResponse.json(
        { success: false, message: "No resume attached to this application." },
        { status: 404 }
      );
    }

    const fileName = application.resumeFileName || "resume.pdf";
    const dispositionType = isDownload ? "attachment" : "inline";
    const contentDisposition = `${dispositionType}; filename="${encodeURIComponent(fileName)}"`;

    // 4. Handle base64 Data URI (PDF only + nosniff)
    if (application.resumeUrl.startsWith("data:")) {
      const commaIdx = application.resumeUrl.indexOf(",");
      const base64Data = commaIdx > -1 ? application.resumeUrl.substring(commaIdx + 1) : "";
      if (!application.resumeUrl.startsWith("data:application/pdf")) {
        return NextResponse.json(
          { success: false, message: "Invalid resume file format." },
          { status: 400 },
        );
      }

      const buffer = Buffer.from(base64Data, "base64");

      return new Response(buffer, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": contentDisposition,
          "Content-Length": buffer.length.toString(),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }

    // 5. Handle external or R2 URL: validate URL safety against SSRF, fetch and pipe cleanly
    if (!isSafeRemoteStorageUrl(application.resumeUrl)) {
      return NextResponse.json(
        { success: false, message: "Unsafe or unsupported resume storage URL." },
        { status: 400 },
      );
    }

    try {
      const externalRes = await fetch(application.resumeUrl);
      if (!externalRes.ok) {
        throw new Error(`Failed to fetch file from remote storage: ${externalRes.status}`);
      }

      const arrayBuffer = await externalRes.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);

      return new Response(buffer, {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": contentDisposition,
          "Content-Length": buffer.length.toString(),
          "X-Content-Type-Options": "nosniff",
          "Cache-Control": "private, max-age=3600",
        },
      });
    } catch (fetchErr) {
      console.error("Error streaming resume from remote storage:", fetchErr);
      return NextResponse.json(
        { success: false, message: "The resume could not be opened. Please try again." },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error("Error serving candidate resume:", error);
    return NextResponse.json(
      { success: false, message: "The resume could not be opened. Please try again." },
      { status: 500 }
    );
  }
}
