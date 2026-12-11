namespace BetterBitrix;

// Ephemeral aggregate only. No chat identifiers or message contents travel across the bridge.
public sealed record ChatUnreadSignal(string Source, int Count, long Change, long ChangedAt, long ObservedAt)
{
    public bool IsCurrent(long now) => Guid.TryParseExact(Source, "D", out _) &&
        Count is >= 0 and <= 1000000 && Change >= 0 &&
        ChangedAt >= 0 && ChangedAt <= ObservedAt &&
        ObservedAt >= now - 12000 && ObservedAt <= now + 3000;
}

public sealed class ChatUnreadTracker
{
    private string? source;
    private long change;
    private long observedAt;
    private long lastShown;
    private bool canNotify;
    public int Count { get; private set; }

    public bool Step(ChatUnreadSignal? signal, long now, bool enabled, bool doNotDisturb)
    {
        if (signal is null || !signal.IsCurrent(now))
        {
            source = null; change = 0; observedAt = 0; Count = 0; canNotify = false;
            return false;
        }
        var allowed = enabled && !doNotDisturb;
        var freshGeneration = source != signal.Source || signal.ObservedAt - observedAt > 12000;
        if (!freshGeneration && signal.ObservedAt < observedAt) return false;
        Count = signal.Count;
        var notify = !freshGeneration && canNotify && allowed && Count > 0 &&
            signal.Change > change && signal.ChangedAt >= now - 10000 &&
            signal.ChangedAt >= observedAt && (lastShown == 0 || now - lastShown >= 5000);
        if (notify) lastShown = now;
        source = signal.Source; observedAt = signal.ObservedAt; canNotify = allowed;
        change = freshGeneration ? signal.Change : Math.Max(change, signal.Change);
        return notify;
    }
}
