package com.booking.cache.impl.lru;

public class LruNode<K,V> {
    public LruNode<K,V> next;
    public LruNode<K,V> prev;
    public K key;
    public V value;
    /** Clock reading, in nanoseconds, at which the entry expires. Unused when the cache has no TTL. */
    public long expiresAtNanos;
}
