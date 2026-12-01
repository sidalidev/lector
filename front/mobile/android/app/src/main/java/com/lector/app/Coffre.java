package com.lector.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.UUID;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * What live sync needs while the app is closed: the public chain id, the proof
 * (encrypted with a Keystore key) and the relay address. Never the keys that
 * open the notes: those stay non-exportable inside the web view.
 */
final class Coffre {

    private static final String CLE = "lector-direct";
    private static final int IV = 12;

    private Coffre() {}

    static SharedPreferences prefs(Context c) {
        return c.getApplicationContext().getSharedPreferences("direct", Context.MODE_PRIVATE);
    }

    static boolean actif(Context c) {
        return prefs(c).contains("chainId");
    }

    static String chainId(Context c) { return prefs(c).getString("chainId", null); }
    static String serveur(Context c) { return prefs(c).getString("serveur", null); }

    /** Random id of this installation's listener, only used to skip its own echoes. */
    static synchronized String appareil(Context c) {
        String a = prefs(c).getString("appareil", null);
        if (a == null) {
            a = UUID.randomUUID().toString();
            prefs(c).edit().putString("appareil", a).apply();
        }
        return a;
    }

    /** True if something changed (new chain, new proof or new relay). */
    static synchronized boolean garder(Context c, String chainId, String preuve, String serveur) throws Exception {
        if (chainId.equals(chainId(c)) && serveur.equals(serveur(c)) && preuve.equals(preuve(c))) return false;
        Cipher ch = Cipher.getInstance("AES/GCM/NoPadding");
        ch.init(Cipher.ENCRYPT_MODE, cle());
        byte[] iv = ch.getIV();
        byte[] ct = ch.doFinal(preuve.getBytes(StandardCharsets.UTF_8));
        byte[] tout = new byte[iv.length + ct.length];
        System.arraycopy(iv, 0, tout, 0, iv.length);
        System.arraycopy(ct, 0, tout, iv.length, ct.length);
        prefs(c).edit()
            .putString("chainId", chainId)
            .putString("serveur", serveur)
            .putString("preuve", Base64.encodeToString(tout, Base64.NO_WRAP))
            .remove("etag")
            .commit();
        return true;
    }

    /** The proof, or null (nothing stored, or the Keystore key is gone). */
    static String preuve(Context c) {
        String p = prefs(c).getString("preuve", null);
        if (p == null) return null;
        try {
            byte[] tout = Base64.decode(p, Base64.NO_WRAP);
            Cipher ch = Cipher.getInstance("AES/GCM/NoPadding");
            ch.init(Cipher.DECRYPT_MODE, cle(), new GCMParameterSpec(128, tout, 0, IV));
            return new String(ch.doFinal(tout, IV, tout.length - IV), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return null;
        }
    }

    static synchronized void oublier(Context c) {
        prefs(c).edit().clear().commit();
        try {
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            ks.deleteEntry(CLE);
        } catch (Exception ignored) {
            // Nothing readable is left without the preferences.
        }
    }

    private static SecretKey cle() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        SecretKey k = (SecretKey) ks.getKey(CLE, null);
        if (k != null) return k;
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(new KeyGenParameterSpec.Builder(CLE, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build());
        return g.generateKey();
    }
}
