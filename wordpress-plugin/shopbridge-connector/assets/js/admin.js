jQuery( function ( $ ) {
	'use strict';

	$( 'form' ).on( 'submit', function ( e ) {
		var action = $( this ).find( 'input[name="shopbridge_action"]' ).val();
		if ( 'disconnect' === action ) {
			var confirmed = window.confirm(
				'Disconnect this store from ShopBridge? Checkout will stop working until you reconnect.'
			);
			if ( ! confirmed ) {
				e.preventDefault();
			}
		}
	} );
} );
