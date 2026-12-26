package com.xolzp.axeron;

import android.graphics.Typeface;
import android.view.*;
import android.view.inputmethod.EditorInfo;
import android.text.*;
import android.widget.*;
import java.security.*;
import java.util.*;
import javax.crypto.*;
import javax.crypto.spec.PBEKeySpec;
import static com.xolzp.axeron.BrowserActivity.*;
import static android.view.ViewGroup.LayoutParams.*;

final class Pin {
    static byte[] derive(char[] digits,byte[] salt)throws GeneralSecurityException{
        PBEKeySpec spec=new PBEKeySpec(digits,salt,210000,256);
        try{return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();}
        finally{spec.clearPassword();Arrays.fill(digits,'\0');}
    }
    static EditText field(BrowserActivity a,String hint){
        EditText e=new EditText(a);e.setHint(hint);e.setTextColor(FG);e.setHintTextColor(SUB);
        e.setGravity(Gravity.CENTER);e.setTextSize(17);e.setSingleLine();
        e.setInputType(InputType.TYPE_CLASS_NUMBER|InputType.TYPE_NUMBER_VARIATION_PASSWORD);
        e.setFilters(new InputFilter[]{new InputFilter.LengthFilter(6)});
        e.setImeOptions(EditorInfo.IME_FLAG_NO_EXTRACT_UI|EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING);
        e.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);e.setSaveEnabled(false);return e;
    }
    static void prompt(BrowserActivity a,boolean unlock,boolean remove){
        boolean existing=a.pinEnabled(),setup=!unlock&&!remove;
        Sheet s=new Sheet(a).setTitle(unlock?"Axeron  /  PIN":remove?a.tr("Вимкнути PIN","Disable PIN"):a.tr("Новий PIN","New PIN"));
        s.dialog.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        if(unlock){
            s.dialog.setCancelable(false);s.dialog.setCanceledOnTouchOutside(false);
            ((LinearLayout)s.title.getParent()).getChildAt(1).setVisibility(View.GONE);
        }else if(setup)s.setMessage(a.tr("6 цифр. PIN блокує вхід після згортання. Відновити його неможливо.",
            "6 digits. Locks after leaving the app. No PIN recovery."));
        EditText old=field(a,a.tr("Поточний PIN","Current PIN")),pin=field(a,a.tr("Новий PIN","New PIN")),again=field(a,a.tr("Повторіть PIN","Repeat PIN"));
        if(existing)s.setView(old);
        if(setup)s.setView(pin).setView(again);
        TextView error=a.label("",14,ALERT);error.setGravity(Gravity.CENTER);s.setView(error);
        TextView submit=s.button(unlock?a.tr("Відкрити","Unlock"):remove?a.tr("Вимкнути","Disable"):a.tr("Зберегти","Save"),0,true,()->{});
        s.setView(submit);
        submit.setOnClickListener(v->{
            long left=a.prefs.getLong("wait",0)-System.currentTimeMillis();
            if(left>0){error.setText(a.tr("Зачекайте, с · ","Wait, seconds · ")+(left+999)/1000);return;}
            if((existing&&old.length()!=6)||(setup&&(pin.length()!=6||!TextUtils.equals(pin.getText(),again.getText())))){
                error.setText(a.tr("Перевірте 6 цифр PIN","Check the six digits"));return;
            }
            char[] input=old.getText().toString().toCharArray(),next=pin.getText().toString().toCharArray();
            submit.setEnabled(false);error.setText("…");
            new Thread(()->{
                try{
                    if(existing&&!MessageDigest.isEqual(Base64.getDecoder().decode(a.prefs.getString("pin","")),
                            derive(input,Base64.getDecoder().decode(a.prefs.getString("salt",""))))){
                        int failures=a.prefs.getInt("fails",0)+1;
                        a.prefs.edit().putInt("fails",failures).putLong("wait",System.currentTimeMillis()+(failures>=5?30000:1000)).commit();
                        a.runOnUiThread(()->{old.setText("");error.setText(a.tr("Невірний PIN","Incorrect PIN"));submit.setEnabled(true);});
                        return;
                    }
                    byte[] salt=new byte[16];new SecureRandom().nextBytes(salt);
                    byte[] hash=setup?derive(next,salt):null;
                    a.runOnUiThread(()->{
                        if(!s.dialog.isShowing()||a.sheet!=s||a.isFinishing())return;
                        android.content.SharedPreferences.Editor e=a.prefs.edit().remove("wait").remove("fails");
                        if(remove)e.remove("pin").remove("salt");
                        if(setup)e.putString("pin",Base64.getEncoder().encodeToString(hash)).putString("salt",Base64.getEncoder().encodeToString(salt));
                        e.apply();s.dialog.dismiss();a.sheet=null;
                        if(remove)a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        else a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
                        if(unlock)a.unlock();else a.settings();
                    });
                }catch(Exception failure){a.runOnUiThread(()->{submit.setEnabled(true);error.setText(a.tr("Помилка PIN","PIN error"));});}
            },"VerifyPIN").start();
        });
        s.unlock=unlock;
        s.show();
        (existing?old:pin).requestFocus();
    }
}
