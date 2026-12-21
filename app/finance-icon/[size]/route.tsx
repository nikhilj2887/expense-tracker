import { ImageResponse } from "next/og";
export async function GET(
  _: Request,
  { params }: { params: Promise<{ size: string }> },
) {
  const { size } = await params;
  if (size !== "192" && size !== "512")
    return new Response(null, { status: 404 });
  const n = Number(size);
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "#101b2b",
        color: "#46ddba",
        fontSize: n * 0.44,
        fontWeight: 700,
      }}
    >
      FF
    </div>,
    { width: n, height: n },
  );
}
