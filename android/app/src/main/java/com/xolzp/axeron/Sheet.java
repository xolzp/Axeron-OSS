package com.xolzp.axeron;

import android.app.Dialog;
import android.content.DialogInterface.*;
import android.graphics.*;
import android.graphics.drawable.*;
import android.view.*;
import android.widget.*;
import static android.view.ViewGroup.LayoutParams.*;
import static com.xolzp.axeron.BrowserActivity.*;

final class Sheet {
    final BrowserActivity a;
    final Dialog dialog;
    boolean unlock;
    final LinearLayout body;
    final TextView title;
    Sheet(BrowserActivity a){
        this.a=a;
        dialog=new Dialog(a,android.R.style.Theme_Material_Dialog_NoActionBar);
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE);
        Window w=dialog.getWindow();
        w.setBackgroundDrawable(new ColorDrawable(Color.TRANSPARENT));
        w.setGravity(Gravity.BOTTOM|Gravity.CENTER_HORIZONTAL);
        w.setDimAmount(.6f);
        w.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        if(a.privateMode||a.pinEnabled())w.addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        ScrollView scroll=new ScrollView(a);
        scroll.setVerticalScrollBarEnabled(false);
        body=a.box(true);body.setGravity(Gravity.TOP);
        int p=a.dp(16);
        body.setPadding(p,a.dp(10),p,p);
        body.setBackground(a.shape(0xff171e28,28));
        View grip=new View(a);grip.setBackground(a.shape(0xff465365,4));
        LinearLayout.LayoutParams gp=new LinearLayout.LayoutParams(a.dp(38),a.dp(4));
        gp.gravity=Gravity.CENTER_HORIZONTAL;body.addView(grip,gp);
        LinearLayout header=a.box(false);
        title=a.label("",21,FG);title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setLetterSpacing(-.025f);
        header.addView(title,a.flex(62));
        header.addView(a.icon(R.drawable.ic_close,a.tr("Закрити","Close"),dialog::dismiss));
        body.addView(header);
        scroll.addView(body,MATCH_PARENT,WRAP_CONTENT);
        scroll.setPadding(a.dp(6),a.dp(12),a.dp(6),a.dp(8));
        dialog.setContentView(scroll);
        dialog.setCanceledOnTouchOutside(true);
        dialog.setOnDismissListener(d->{if(a.sheet==this)a.sheet=null;});
    }
    Sheet setTitle(String s){title.setText(s);dialog.setTitle(s);return this;}
    Sheet setMessage(String s){
        TextView t=a.label(s,15,SUB);t.setSingleLine(false);t.setEllipsize(null);
        t.setLineSpacing(a.dp(3),1);t.setPadding(4,0,4,a.dp(12));return setView(t);
    }
    Sheet setView(View v){
        LinearLayout.LayoutParams lp=new LinearLayout.LayoutParams(MATCH_PARENT,WRAP_CONTENT);
        lp.bottomMargin=a.dp(6);body.addView(v,lp);return this;
    }
    TextView button(String s,int glyph,boolean primary,Runnable action){
        TextView t=a.label(s,15,primary?BG:FG);
        t.setTypeface(Typeface.create("sans-serif-medium",Typeface.NORMAL));
        t.setMinHeight(a.dp(50));t.setPadding(a.dp(15),a.dp(8),a.dp(12),a.dp(8));
        t.setSingleLine(false);t.setMaxLines(2);
        if(glyph!=0){
            t.setCompoundDrawablesWithIntrinsicBounds(glyph,0,0,0);
            t.setCompoundDrawableTintList(android.content.res.ColorStateList.valueOf(a.privateMode?0xffcbb8ff:TEAL));
            t.setCompoundDrawablePadding(a.dp(14));
        }else t.setGravity(Gravity.CENTER);
        t.setBackground(new RippleDrawable(android.content.res.ColorStateList.valueOf(0x33ffffff),
            a.shape(primary?TEAL:0xff232e3b,16),null));
        t.setOnClickListener(v->{dialog.dismiss();action.run();});
        return t;
    }
    Sheet action(String s,int glyph,Runnable action){return setView(button(s,glyph,false,action));}
    Sheet setPositiveButton(String s,OnClickListener f){return setView(button(s,0,true,()->{if(f!=null)f.onClick(dialog,-1);}));}
    Sheet setNegativeButton(int s,OnClickListener f){return action(a.getString(s),0,()->{if(f!=null)f.onClick(dialog,-2);});}
    Sheet setNeutralButton(String s,OnClickListener f){return action(s,0,()->f.onClick(dialog,-3));}
    Sheet setItems(String[] rows,OnClickListener f){return setSingleChoiceItems(rows,-1,f);}
    Sheet setSingleChoiceItems(String[] rows,int checked,OnClickListener f){
        for(int i=0;i<rows.length;i++){
            int n=i;setView(button(rows[i],0,i==checked,()->f.onClick(dialog,n)));
        }
        return this;
    }
    Sheet setMultiChoiceItems(String[] rows,boolean[] checked,OnMultiChoiceClickListener f){
        for(int i=0;i<rows.length;i++){
            int n=i;CheckBox check=new CheckBox(a);check.setText(rows[i]);check.setTextColor(FG);
            check.setMinHeight(a.dp(48));check.setChecked(checked[i]);
            check.setOnCheckedChangeListener((v,on)->f.onClick(dialog,n,on));setView(check);
        }
        return this;
    }
    void show(){
        if((a.locked&&!unlock)||a.isFinishing()||a.isDestroyed())return;
        if(a.sheet!=null)a.sheet.dialog.dismiss();
        a.sheet=this;
        Window w=dialog.getWindow();
        w.setWindowAnimations(0);
        dialog.show();
        w.setLayout(Math.min(a.dp(540),a.dp(a.getResources().getConfiguration().screenWidthDp)),WRAP_CONTENT);
        if(!a.lite){
            body.setTranslationY(a.dp(36));body.setAlpha(0f);
            body.animate().translationY(0).alpha(1f).setDuration(190).setInterpolator(new android.view.animation.DecelerateInterpolator()).start();
        }
    }
}
