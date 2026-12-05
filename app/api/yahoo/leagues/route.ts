import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
    const supabase = await createClient();

    const {
        data: { user },
        error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
        return NextResponse.json(
            {
                success: false,
                error: "You must be signed in.",
            },
            { status: 401 }
        );
    }

    const admin = createAdminClient();

    const { data: connection, error: connectionError } =
        await admin
            .from("yahoo_connections")
            .select("access_token, expires_at")
            .eq("user_id", user.id)
            .maybeSingle();

    if (connectionError || !connection) {
        return NextResponse.json(
            {
                success: false,
                error: "No Yahoo connection found.",
            },
            { status: 404 }
        );
    }

    if (
        !connection.access_token ||
        !connection.expires_at ||
        Date.parse(connection.expires_at) <= Date.now()
    ) {
        return NextResponse.json(
            {
                success: false,
                error: "Yahoo access token has expired. Please reconnect Yahoo.",
            },
            { status: 401 }
        );
    }

    const yahooResponse = await fetch(
        "https://fantasysports.yahooapis.com/fantasy/v2/users;use_login=1/games;game_codes=nfl/leagues?format=json",
        {
            method: "GET",
            headers: {
                Authorization: `Bearer ${connection.access_token}`,
                Accept: "application/json",
            },
            cache: "no-store",
        }
    );

    if (!yahooResponse.ok) {
    const challenge =
        yahooResponse.headers.get("www-authenticate") ?? "";

    const errorCode =
        challenge.match(/error="([a-zA-Z0-9_-]+)"/i)?.[1] ??
        "not_provided";

    const errorBody = await yahooResponse.text();

    const diagnostic = /insufficient.scope/i.test(errorBody)
        ? "insufficient_scope"
        : /invalid.token/i.test(errorBody)
            ? "invalid_token"
            : /expired.token|token.expired/i.test(errorBody)
                ? "expired_token"
                : "unknown";

    console.error("Yahoo Fantasy API request failed:", {
        status: yahooResponse.status,
        errorCode,
        diagnostic,
    });

    return NextResponse.json(
        {
            success: false,
            error: "Unable to retrieve Yahoo fantasy leagues.",
            status: yahooResponse.status,
            yahoo_error: errorCode,
            diagnostic,
        },
        { status: yahooResponse.status }
    );
}

    const yahooData = await yahooResponse.json();

    return NextResponse.json(
        {
            success: true,
            data: yahooData,
        },
        {
            headers: {
                "Cache-Control": "private, no-store",
            },
        }
    );
}