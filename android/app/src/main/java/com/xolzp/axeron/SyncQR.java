package com.xolzp.axeron;

import com.google.zxing.*;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.qrcode.QRCodeReader;

final class SyncQR {
    static String decode(LuminanceSource source)throws Exception{
        String value=new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(source))).getText();
        String prefix="axeron-sync:v1:";
        if(!value.startsWith(prefix))throw new java.io.IOException();
        String token=value.substring(prefix.length());
        Nearby.parse(token);
        return token;
    }
}
