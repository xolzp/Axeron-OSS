package com.xolzp.axeron;

import android.graphics.*;
import android.graphics.drawable.Drawable;

/** Static layered ridges with a soft aurora, sized to the available window. */
final class Horizon extends Drawable {
    private final Paint ink=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path ridge=new Path();
    private Shader sky;
    @Override protected void onBoundsChange(Rect bounds){
        float w=bounds.width(),h=bounds.height();
        sky=new RadialGradient(.72f*w,.06f*h,Math.max(w*.74f,h*.67f),
            new int[]{0xff205855,0xff123338,0xff101d26,0xff0e141d},
            new float[]{0,.38f,.72f,1},Shader.TileMode.CLAMP);
    }
    @Override public void draw(Canvas canvas){
        float w=getBounds().width(),h=getBounds().height();
        ink.setShader(sky);canvas.drawRect(getBounds(),ink);ink.setShader(null);
        ink.setColor(0x77bff9ed);
        for(int i=1;i<=34;i++){
            float x=((i*173)%101)*w/101,y=((i*31)%79)*h/330;
            canvas.drawCircle(x,y,1+i%3*.44f,ink);
        }
        for(int layer=0;layer<3;layer++){
            float base=h*(.84f+.065f*layer);
            ridge.reset();ridge.moveTo(0,base);
            ridge.cubicTo(.21f*w,base-.15f*h,.36f*w,base+.1f*h,.61f*w,base-.025f*h);
            ridge.cubicTo(.82f*w,base-.13f*h,.92f*w,base-.1f*h,w,base-.16f*h);
            ridge.lineTo(w,h);ridge.lineTo(0,h);ridge.close();
            ink.setColor(layer==0?0x302c7976:layer==1?0x70306a72:0xff132831);
            canvas.drawPath(ridge,ink);
        }
    }
    @Override public void setAlpha(int value){ink.setAlpha(value);}
    @Override public void setColorFilter(ColorFilter filter){ink.setColorFilter(filter);}
    @Override public int getOpacity(){return PixelFormat.OPAQUE;}
}
