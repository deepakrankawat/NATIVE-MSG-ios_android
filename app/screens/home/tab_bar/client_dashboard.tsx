// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React from 'react';
import {Image, StyleSheet, View} from 'react-native';
import tinycolor from 'tinycolor2';

import {BOTTOM_TAB_ICON_SIZE} from '@constants/view';

type Props = {
    isFocused: boolean;
    theme: Theme;
}

const LexocratesMarkDark = require('../../../../assets/override/images/lexocrates-mark-dark.png');
const LexocratesMarkLight = require('../../../../assets/override/images/lexocrates-mark-light.png');

const styles = StyleSheet.create({
    logo: {
        height: BOTTOM_TAB_ICON_SIZE,
        width: BOTTOM_TAB_ICON_SIZE,
    },
    selected: {
        transform: [{scale: 1.08}],
    },
    unselected: {
        opacity: 0.64,
    },
});

const ClientDashboard = ({isFocused, theme}: Props) => {
    const logo = tinycolor(theme.centerChannelBg).isLight() ? LexocratesMarkDark : LexocratesMarkLight;

    return (
        <View>
            <Image
                accessibilityIgnoresInvertColors={true}
                resizeMode='contain'
                source={logo}
                style={[styles.logo, isFocused ? styles.selected : styles.unselected]}
            />
        </View>
    );
};

export default ClientDashboard;
