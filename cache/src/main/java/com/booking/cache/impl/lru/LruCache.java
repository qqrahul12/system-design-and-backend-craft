package com.booking.cache.impl.lru;

import com.booking.cache.Cache;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.LongSupplier;

/**
 * LRU cache built from a hash map and a doubly linked list. One lock guards both, so they cannot
 * drift apart. Entries optionally expire a fixed time after they were last written.
 */
public class LruCache<K,V> implements Cache<K,V> {

    private final int capacity;
    private final long ttlNanos; // 0 = entries never expire
    private final LongSupplier nanoClock;
    private final Map<K, LruNode<K,V>> map = new HashMap<>();
    private final LruLinkedList<K,V> lruList = new LruLinkedList<>();
    private final ReentrantLock lock = new ReentrantLock();

    private long hits;
    private long misses;

    /** A cache whose entries never expire. */
    public LruCache(int maxSize) {
        this(maxSize, 0, System::nanoTime);
    }

    public LruCache(int maxSize, long ttlMillis) {
        this(maxSize, requirePositive(ttlMillis, "ttlMillis"), System::nanoTime);
    }

    LruCache(int maxSize, long ttlMillis, LongSupplier nanoClock) {
        this.capacity = (int) requirePositive(maxSize, "maxSize");
        this.ttlNanos = TimeUnit.MILLISECONDS.toNanos(ttlMillis);
        this.nanoClock = nanoClock;
    }

    @Override
    public V get(K key) {
        lock.lock();
        try {
            LruNode<K, V> node = liveNode(key);
            if (node == null) {
                misses++;
                return null;
            }
            lruList.moveToHead(node);
            hits++;
            return node.value;
        } finally {
            lock.unlock();
        }
    }

    @Override
    public Optional<V> getOptional(K key) {
        return Optional.ofNullable(get(key));
    }

    @Override
    public void put(K key, V value) {
        lock.lock();
        try {
            LruNode<K,V> node = map.get(key);
            if (node != null) {
                lruList.moveToHead(node);
            } else {
                if (map.size() >= capacity) {
                    map.remove(lruList.removeFromTail());
                }
                node = new LruNode<>();
                node.key = key;
                map.put(key, node);
                lruList.addToHead(node);
            }
            node.value = value;
            node.expiresAtNanos = nanoClock.getAsLong() + ttlNanos;
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void remove(K key) {
        lock.lock();
        try {
            LruNode<K,V> node = map.remove(key);
            if (node != null) {
                lruList.removeNode(node);
            }
        } finally {
            lock.unlock();
        }
    }

    @Override
    public void clear() {
        lock.lock();
        try {
            map.clear();
            lruList.clear();
        } finally {
            lock.unlock();
        }
    }

    /** Number of entries that have not expired. */
    @Override
    public int size() {
        lock.lock();
        try {
            map.values().removeIf(node -> {
                if (!isExpired(node)) {
                    return false;
                }
                lruList.removeNode(node);
                return true;
            });
            return map.size();
        } finally {
            lock.unlock();
        }
    }

    @Override
    public boolean isEmpty() {
        return size() == 0;
    }

    /** Hits of the whole cache; they are not tracked per key. */
    @Override
    public long getHits(K key) {
        lock.lock();
        try {
            return hits;
        } finally {
            lock.unlock();
        }
    }

    /** Misses of the whole cache; they are not tracked per key. */
    @Override
    public long getMisses(K key) {
        lock.lock();
        try {
            return misses;
        } finally {
            lock.unlock();
        }
    }

    @Override
    public long getTimeToLive(K key) {
        lock.lock();
        try {
            LruNode<K,V> node = liveNode(key);
            if (node == null) {
                return 0;
            }
            return ttlNanos == 0
                    ? Long.MAX_VALUE
                    : TimeUnit.NANOSECONDS.toMillis(node.expiresAtNanos - nanoClock.getAsLong());
        } finally {
            lock.unlock();
        }
    }

    /** The node for the key, or null if there is none or it has expired. Call with the lock held. */
    private LruNode<K,V> liveNode(K key) {
        LruNode<K,V> node = map.get(key);
        if (node != null && isExpired(node)) {
            map.remove(key);
            lruList.removeNode(node);
            return null;
        }
        return node;
    }

    private boolean isExpired(LruNode<K,V> node) {
        return ttlNanos != 0 && nanoClock.getAsLong() - node.expiresAtNanos >= 0;
    }

    private static long requirePositive(long value, String name) {
        if (value <= 0) {
            throw new IllegalArgumentException(name + " must be positive");
        }
        return value;
    }
}
