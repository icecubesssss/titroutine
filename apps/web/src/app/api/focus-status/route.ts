import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';

// Polled by the Titroutine Focus Guard Chrome extension (extensions/chrome).
// The extension sends the site's Supabase session cookies, so this only ever
// reports on the signed-in user's own tasks.
export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ signedIn: false, focusing: false, task: null }, { status: 401, headers });
    }

    // Multiple tasks can run in_progress concurrently; return the most recent
    // as `task` for backwards compatibility plus the full `tasks` list.
    const { data: rows, error } = await supabase
      .from('tasks')
      .select('id, title, focus_duration, updated_at')
      .eq('user_id', user.id)
      .eq('status', 'in_progress')
      .order('updated_at', { ascending: false });

    if (error) {
      console.error('focus-status query error:', error);
      return NextResponse.json({ error: 'Failed to load focus status' }, { status: 500, headers });
    }

    const activeTasks = (rows ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      focusDuration: t.focus_duration,
      startedAt: t.updated_at,
    }));
    const task = activeTasks[0] ?? null;

    return NextResponse.json(
      {
        signedIn: true,
        focusing: activeTasks.length > 0,
        activeCount: activeTasks.length,
        task,
        tasks: activeTasks,
      },
      { headers },
    );
  } catch (error) {
    console.error('focus-status error:', error);
    return NextResponse.json({ error: 'Failed to load focus status' }, { status: 500, headers });
  }
}
