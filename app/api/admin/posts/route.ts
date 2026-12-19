import { NextRequest, NextResponse } from 'next/server';
import { getAllPosts } from '@/lib/firestore';
import { requireAdmin } from '@/lib/auth/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const auth = await requireAdmin(request);
        if (!auth.ok) return auth.response;
        const posts = await getAllPosts();
        return NextResponse.json({ posts });
    } catch (error) {
        console.error('Error fetching admin posts:', error);
        return NextResponse.json({ error: 'Failed to fetch admin posts' }, { status: 500 });
    }
}
