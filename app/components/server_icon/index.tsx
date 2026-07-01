// Copyright (c) 2015-present Mattermost, Inc. All Rights Reserved.
// See LICENSE.txt for license information.

import React, {useMemo} from 'react';
import {Image, type ImageStyle, type StyleProp, StyleSheet, type TextStyle, View, type ViewStyle} from 'react-native';

import Badge from '@components/badge';
import TouchableWithFeedback from '@components/touchable_with_feedback';
import {useTheme} from '@context/theme';
import tinycolor from 'tinycolor2';

const LexocratesMarkDark = require('../../../assets/override/images/lexocrates-mark-dark.png');
const LexocratesMarkLight = require('../../../assets/override/images/lexocrates-mark-light.png');

type Props = {
    badgeBackgroundColor?: string;
    badgeBorderColor?: string;
    badgeColor?: string;
    badgeStyle?: StyleProp<TextStyle>;
    hasUnreads: boolean;
    mentionCount: number;
    onPress?: () => void;
    size?: number;
    style?: StyleProp<ViewStyle>;
    testID?: string;
    unreadStyle?: StyleProp<TextStyle>;
}

const hitSlop = {top: 20, bottom: 5, left: 40, right: 20};

const styles = StyleSheet.create({
    container: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    badge: {
        left: 13,
        top: -8,
    },
    unread: {
        left: 18,
        top: -5,
    },
    logo: {
        borderRadius: 4,
    },
});

export default function ServerIcon({
    badgeBackgroundColor,
    badgeBorderColor,
    badgeColor,
    badgeStyle,
    hasUnreads,
    mentionCount,
    onPress,
    size = 24,
    style,
    testID,
    unreadStyle,
}: Props) {
    const theme = useTheme();
    const logo = tinycolor(theme.centerChannelBg).isLight() ? LexocratesMarkDark : LexocratesMarkLight;
    const hasBadge = Boolean(mentionCount || hasUnreads);
    const count = mentionCount || (hasUnreads ? -1 : 0);
    const memoizedStyle = useMemo(() => {
        return [(badgeStyle || styles.badge), count > -1 ? undefined : (unreadStyle || styles.unread)];
    }, [badgeStyle, count, unreadStyle]);
    const logoStyle = useMemo<StyleProp<ImageStyle>>(() => {
        return [
            styles.logo,
            {
                height: size,
                width: size,
            },
        ];
    }, [size]);

    return (
        <View style={[styles.container, style]}>
            <TouchableWithFeedback
                disabled={onPress === undefined}
                onPress={onPress}
                type='opacity'
                testID={testID}
                hitSlop={hitSlop}
            >
                <Image
                    source={logo}
                    resizeMode='contain'
                    style={logoStyle}
                />
                <Badge
                    borderColor={badgeBorderColor || theme.sidebarTeamBarBg}
                    backgroundColor={badgeBackgroundColor}
                    color={badgeColor}
                    visible={hasBadge}
                    style={memoizedStyle}
                    testID={`${testID}.badge`}
                    value={count}
                />
            </TouchableWithFeedback>
        </View>
    );
}
